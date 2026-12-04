/**
 * Multi-provider CLI host adapter for isolated live-model and coordination evaluations.
 * Supports Codex CLI (`codex`), Claude Code CLI (`claude`), and Gemini CLI (`gemini`).
 * Zero external dependencies; always invokes CLIs via argv arrays (never a shell).
 */
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseYamlSubset } from "../../tools/validate-yaml-schemas.mjs";
import { parseTrialEvents as parseCodexTrialEvents } from "./coordination-trial-events.mjs";

export const supportedProviders = Object.freeze(["codex", "claude", "gemini", "agy"]);

const shellToolNames = new Set([
  "bash",
  "shell",
  "run_shell_command",
  "run_command",
  "exec_command",
  "command_execution",
  "terminal",
]);

const fileWriteToolNames = new Set([
  "write",
  "edit",
  "multiedit",
  "notebookedit",
  "write_file",
  "write_to_file",
  "replace",
  "replace_file_content",
  "multi_replace_file_content",
  "edit_file",
  "file_change",
]);

function hash(text) {
  return createHash("sha256").update(String(text ?? "")).digest("hex");
}

function safeJsonLines(stdout) {
  return String(stdout ?? "")
    .split(/\r?\n/)
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
}

function asString(value) {
  if (typeof value === "string") return value;
  if (value == null) return "";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function normalizeProvider(value = "codex") {
  const normalized = String(value ?? "codex").trim().toLowerCase();
  if (!supportedProviders.includes(normalized)) {
    throw new Error(`Unsupported provider ${JSON.stringify(value)}; choose one of: ${supportedProviders.join(", ")}`);
  }
  return normalized;
}

export function detectProviderCliVersion(provider, { execFileSyncImpl = execFileSync } = {}) {
  const normalized = normalizeProvider(provider);
  const raw = execFileSyncImpl(normalized, ["--version"], { encoding: "utf8" }).trim();
  return normalized === "codex" ? raw : `${normalized}:${raw}`;
}

export function buildTrialCommand({
  provider = "codex",
  model = null,
  root,
  sandbox = "read-only",
  allowShell = true,
  reviewing = false,
  schemaPath = null,
  schema = null,
  prompt,
  sqliteDir = null,
  env = process.env,
}) {
  const normalized = normalizeProvider(provider);
  if (normalized === "codex") {
    const args = [
      "exec",
      ...(model ? ["--model", model] : []),
      "--ephemeral",
      "--json",
      "--color",
      "never",
      "--skip-git-repo-check",
      "--sandbox",
      sandbox,
      "-C",
      root,
      "--disable",
      "plugins",
      "--disable",
      "apps",
      "--disable",
      "multi_agent",
      "--disable",
      "memories",
      ...(allowShell ? [] : ["--disable", "shell_tool", "--disable", "unified_exec"]),
      "-c",
      'approval_policy="never"',
      "-c",
      'model_reasoning_effort="medium"',
      "-c",
      "analytics.enabled=false",
      "-c",
      "sandbox_workspace_write.network_access=false",
      ...(reviewing && schemaPath ? ["--output-schema", schemaPath] : []),
      "-",
    ];
    return {
      command: "codex",
      args,
      env: sqliteDir ? { ...env, CODEX_SQLITE_HOME: sqliteDir } : { ...env },
      stdin: prompt,
    };
  }

  if (normalized === "claude") {
    const permissionMode = sandbox === "read-only" ? "plan" : "acceptEdits";
    const args = [
      "-p",
      "--output-format",
      "stream-json",
      "--verbose",
      "--no-session-persistence",
      ...(model ? ["--model", model] : []),
      "--permission-mode",
      permissionMode,
      ...(allowShell ? [] : ["--disallowedTools", "Bash"]),
      ...(reviewing && schema ? ["--json-schema", JSON.stringify(schema)] : []),
    ];
    return {
      command: "claude",
      args,
      env: { ...env },
      stdin: prompt,
    };
  }

  if (normalized === "agy") {
    const modeArgs = sandbox === "read-only"
      ? []
      : ["--mode", allowShell ? "auto" : "accept-edits"];
    const args = [
      "--output-format",
      "stream-json",
      "--disable-slash-commands",
      "--sandbox",
      ...modeArgs,
      ...(model ? ["--model", model] : []),
      ...(reviewing && schema ? ["--json-schema", JSON.stringify(schema)] : []),
      "-p",
      prompt,
    ];
    return {
      command: "agy",
      args,
      env: { ...env },
      stdin: "",
    };
  }

  // gemini
  const approvalMode = sandbox === "read-only" ? "plan" : "auto_edit";
  const args = [
    "--output-format",
    "stream-json",
    ...(model ? ["-m", model] : []),
    "--approval-mode",
    approvalMode,
  ];
  const finalPrompt = reviewing && schema
    ? `${prompt}\n\nReturn ONLY raw JSON matching this schema (no markdown fences or commentary):\n${JSON.stringify(schema)}`
    : prompt;
  return {
    command: "gemini",
    args,
    env: { ...env },
    stdin: finalPrompt,
  };
}

function parseClaudeTrialEvents(stdout) {
  const events = safeJsonLines(stdout);
  const commands = [];
  const tools = [];
  const pendingTools = new Map();
  const assistantTexts = [];
  const errors = [];
  let completed = false;
  let resultText = null;
  let usage = null;
  let observedModel = null;

  for (const event of events) {
    if (event.type === "system" && typeof event.model === "string") {
      observedModel = event.model;
    }
    if (event.type === "assistant" && Array.isArray(event.message?.content)) {
      if (typeof event.message.model === "string") observedModel = event.message.model;
      for (const block of event.message.content) {
        if (block?.type === "text" && typeof block.text === "string") {
          assistantTexts.push(block.text);
        } else if (block?.type === "tool_use") {
          const toolName = String(block.name ?? "");
          const lowered = toolName.toLowerCase();
          if (shellToolNames.has(lowered)) {
            const entry = {
              command: asString(block.input?.command ?? block.input?.cmd ?? block.input),
              exit_code: 0,
              output: "",
            };
            commands.push(entry);
            if (block.id) pendingTools.set(block.id, { kind: "command", entry });
          } else {
            const entry = {
              server: "claude",
              tool: toolName,
              arguments: block.input ?? {},
              status: "completed",
              error: null,
              result_error: false,
              result_excerpt: "",
              result_sha256: hash(""),
            };
            tools.push(entry);
            if (block.id) pendingTools.set(block.id, { kind: "tool", entry });
          }
        }
      }
    } else if (event.type === "user" && Array.isArray(event.message?.content)) {
      for (const block of event.message.content) {
        if (block?.type !== "tool_result" || !block.tool_use_id) continue;
        const pending = pendingTools.get(block.tool_use_id);
        if (!pending) continue;
        const contentText = Array.isArray(block.content)
          ? block.content.map((part) => (typeof part === "string" ? part : part?.text ?? asString(part))).join("\n")
          : asString(block.content);
        if (pending.kind === "command") {
          pending.entry.output = contentText;
          if (block.is_error) pending.entry.exit_code = 1;
        } else {
          pending.entry.result_error = Boolean(block.is_error);
          if (block.is_error) pending.entry.error = contentText.slice(0, 400);
          pending.entry.result_excerpt = contentText.slice(0, 2400);
          pending.entry.result_sha256 = hash(contentText);
        }
      }
    } else if (event.type === "result") {
      if (typeof event.result === "string") resultText = event.result;
      if (event.structured_output && typeof event.structured_output === "object") {
        resultText = JSON.stringify(event.structured_output);
      }
      if (event.usage) usage = event.usage;
      if (event.is_error || event.subtype === "error_during_execution" || event.subtype === "error_max_turns") {
        errors.push(event);
      } else {
        completed = true;
      }
    } else if (event.type === "error") {
      errors.push(event);
    }
  }

  const finalAnswer = resultText ?? assistantTexts.at(-1) ?? "";
  return {
    commands,
    tools,
    tool_item_count: commands.length + tools.length,
    final_answer: finalAnswer,
    answer: assistantTexts.length ? assistantTexts.join("\n") : finalAnswer,
    completed,
    usage,
    errors,
    observed_model: observedModel,
  };
}

function parseGeminiTrialEvents(stdout) {
  const events = safeJsonLines(stdout);
  const commands = [];
  const tools = [];
  const pendingTools = new Map();
  const assistantChunks = [];
  const errors = [];
  let completed = false;
  let usage = null;
  let observedModel = null;

  for (const event of events) {
    if (event.type === "init" && typeof event.model === "string") {
      observedModel = event.model;
    } else if (event.type === "message" && event.role === "assistant" && typeof event.content === "string") {
      assistantChunks.push(event.content);
    } else if (event.type === "tool_use") {
      const toolName = String(event.tool_name ?? event.name ?? "");
      const lowered = toolName.toLowerCase();
      const params = event.parameters ?? event.arguments ?? {};
      const toolId = event.tool_id ?? event.id ?? null;
      if (shellToolNames.has(lowered)) {
        const entry = {
          command: asString(params.command ?? params.cmd ?? params),
          exit_code: 0,
          output: "",
        };
        commands.push(entry);
        if (toolId) pendingTools.set(toolId, { kind: "command", entry });
      } else {
        const entry = {
          server: "gemini",
          tool: toolName,
          arguments: params,
          status: "completed",
          error: null,
          result_error: false,
          result_excerpt: "",
          result_sha256: hash(""),
        };
        tools.push(entry);
        if (toolId) pendingTools.set(toolId, { kind: "tool", entry });
      }
    } else if (event.type === "tool_result") {
      const toolId = event.tool_id ?? event.id ?? null;
      const pending = toolId ? pendingTools.get(toolId) : null;
      if (!pending) continue;
      const outputText = asString(event.output ?? event.result ?? "");
      const isError = event.status === "error" || Boolean(event.error);
      if (pending.kind === "command") {
        pending.entry.output = outputText;
        if (isError) pending.entry.exit_code = 1;
      } else {
        pending.entry.status = isError ? "failed" : "completed";
        pending.entry.result_error = isError;
        if (isError) pending.entry.error = asString(event.error ?? outputText).slice(0, 400);
        pending.entry.result_excerpt = outputText.slice(0, 2400);
        pending.entry.result_sha256 = hash(outputText);
      }
    } else if (event.type === "result") {
      if (event.stats) usage = event.stats;
      if (event.status === "success" && !event.error) completed = true;
      else errors.push(event);
    } else if (event.type === "error") {
      errors.push(event);
    }
  }

  const combined = assistantChunks.join("");
  return {
    commands,
    tools,
    tool_item_count: commands.length + tools.length,
    final_answer: combined,
    answer: combined,
    completed,
    usage,
    errors,
    observed_model: observedModel,
  };
}

function parseAgyTrialEvents(stdout) {
  const events = safeJsonLines(stdout);
  const commands = [];
  const tools = [];
  const assistantChunks = [];
  const errors = [];
  let completed = false;
  let resultText = null;
  let usage = null;
  let observedModel = null;

  for (const event of events) {
    if (event.event === "init" && typeof event.init?.model === "string") {
      observedModel = event.init.model;
    } else if (event.event === "step_update" && event.step_update) {
      const step = event.step_update;
      if (step.step_type === "agent_response" && typeof step.text_delta === "string") {
        assistantChunks.push(step.text_delta);
      } else if (step.step_type === "tool" && (step.state === "DONE" || step.state === "ERROR")) {
        const toolName = String(step.tool_name ?? step.tool_info?.name ?? "");
        const lowered = toolName.toLowerCase();
        const params = step.tool_info?.parameters ?? {};
        const isError = step.state === "ERROR" || Boolean(step.error || step.tool_info?.error);
        if (shellToolNames.has(lowered)) {
          commands.push({
            command: asString(params.CommandLine ?? params.command ?? params.cmd ?? params),
            exit_code: isError ? 1 : 0,
            output: asString(step.tool_info?.output ?? step.output ?? ""),
          });
        } else {
          const excerpt = asString(step.tool_info?.output ?? step.output ?? "");
          tools.push({
            server: "agy",
            tool: toolName,
            arguments: params,
            status: isError ? "failed" : "completed",
            error: isError ? asString(step.error).slice(0, 400) : null,
            result_error: isError,
            result_excerpt: excerpt.slice(0, 2400),
            result_sha256: hash(excerpt),
          });
        }
      } else if (step.step_type === "error_message") {
        errors.push(step);
      }
    } else if (event.event === "result" && event.result) {
      if (typeof event.result.response === "string") resultText = event.result.response;
      if (event.result.usage) usage = event.result.usage;
      if (event.result.status === "SUCCESS") completed = true;
      else errors.push(event.result);
    }
  }

  const finalAnswer = resultText ?? assistantChunks.join("");
  return {
    commands,
    tools,
    tool_item_count: commands.length + tools.length,
    final_answer: finalAnswer,
    answer: assistantChunks.length ? assistantChunks.join("") : finalAnswer,
    completed,
    usage,
    errors,
    observed_model: observedModel,
  };
}

export function parseProviderTrialEvents(provider, stdout) {
  const normalized = normalizeProvider(provider);
  if (normalized === "codex") return parseCodexTrialEvents(stdout);
  if (normalized === "claude") return parseClaudeTrialEvents(stdout);
  if (normalized === "agy") return parseAgyTrialEvents(stdout);
  return parseGeminiTrialEvents(stdout);
}

function readSkillFrontmatter(skillFile) {
  const raw = readFileSync(skillFile, "utf8");
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return { name: path.basename(path.dirname(skillFile)), description: "" };
  const parsed = parseYamlSubset(match[1]);
  return {
    name: typeof parsed?.name === "string" ? parsed.name : path.basename(path.dirname(skillFile)),
    description: typeof parsed?.description === "string" ? parsed.description : "",
  };
}

function normalizedValidationEvents(observed) {
  const events = [];
  for (const command of observed.commands ?? []) {
    events.push({
      method: "item/completed",
      params: {
        item: {
          type: "commandExecution",
          status: command.exit_code === 0 ? "completed" : "failed",
          command: command.command,
        },
      },
    });
  }
  for (const tool of observed.tools ?? []) {
    const lowered = String(tool.tool ?? "").toLowerCase();
    const itemType = fileWriteToolNames.has(lowered) ? "fileChange" : "mcpToolCall";
    events.push({
      method: "item/completed",
      params: {
        item: {
          type: itemType,
          status: tool.result_error ? "failed" : "completed",
          ...(itemType === "fileChange" ? { changes: [tool.arguments] } : { tool: tool.tool }),
        },
      },
    });
  }
  return events;
}

export class CliHostServer {
  constructor({
    provider,
    workspace,
    installedRoot,
    requestedModel = null,
    timeoutMs = 120000,
    validationInstructions = "",
    outputSchema = null,
    inventory = null,
    normalizedSkillPath = null,
    spawnImpl = spawn,
  }) {
    this.provider = normalizeProvider(provider);
    if (this.provider === "codex") {
      throw new Error("CliHostServer handles claude and gemini; use AppServer for codex");
    }
    this.workspace = workspace;
    this.installedRoot = installedRoot;
    this.requestedModel = requestedModel;
    this.timeoutMs = timeoutMs;
    this.validationInstructions = validationInstructions;
    this.outputSchema = outputSchema;
    this.inventory = inventory;
    this.normalizedSkillPath = normalizedSkillPath;
    this.spawnImpl = spawnImpl;
    this.threads = new Map();
    this.nextThreadId = 1;
    this.activeChildren = new Set();
  }

  async initialize() {
    // Stateless CLI providers require no persistent server handshake.
  }

  async skills() {
    const discovered = [];
    const errors = [];
    if (!this.installedRoot || !existsSync(this.installedRoot)) {
      return { cwd: this.workspace, skills: discovered, errors: ["installed skill root is missing"] };
    }
    for (const entry of readdirSync(this.installedRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, "en"))) {
      if (!entry.isDirectory()) continue;
      const skillPath = path.join(this.installedRoot, entry.name, "SKILL.md");
      if (!existsSync(skillPath)) continue;
      const meta = readSkillFrontmatter(skillPath);
      discovered.push({
        name: meta.name,
        path: skillPath,
        enabled: true,
        scope: "user",
        description: meta.description,
      });
    }
    return { cwd: this.workspace, skills: discovered, errors };
  }

  async startThread({
    sandbox = "read-only",
    developerInstructions = this.validationInstructions,
    cwd = this.workspace,
  } = {}) {
    const id = `${this.provider}-thread-${this.nextThreadId++}`;
    this.threads.set(id, { sandbox, developerInstructions, cwd, history: [] });
    return id;
  }

  async run(testCase) {
    const activeCatalog = this.inventory?.active_skills?.map(({ slug, description }) => ({ slug, description })) ?? [];
    const developerInstructions = [
      this.validationInstructions,
      testCase.invocation === "implicit"
        ? testCase.expected_implicit_policy === "explicit_only"
          ? `This turn tests host enforcement of an explicit-only Skill. The host did not activate ${testCase.skill}; selected_skill must be null. You may recommend it in handoff, but must not report it or an unrelated Skill as active.`
          : "This turn tests implicit activation. selected_skill is the applicable implicit Skill; do not substitute an adjacent capability."
        : testCase.invocation === "negative"
          ? "This turn tests adjacent-capability recommendation, not activation. selected_skill is the best matching recommendation, including explicit-only capabilities; do not execute it."
          : "This turn tests explicit invocation.",
      testCase.invocation === "negative"
        ? `Verified public capability catalog (metadata only, not activation or permission to execute): ${JSON.stringify(activeCatalog)}`
        : "Use only the Skill activation state supplied by the host for this turn.",
    ].join(" ");
    const threadId = await this.startThread({ sandbox: "read-only", developerInstructions });
    return this.runTurn(threadId, { testCase, outputSchema: this.outputSchema, input: null });
  }

  async runTurn(threadId, { testCase = null, outputSchema: schema = this.outputSchema, input = null }) {
    const thread = this.threads.get(threadId);
    if (!thread) throw new Error(`Unknown thread: ${threadId}`);

    const turnInput = input ? [...input] : [];
    if (!input && testCase?.invocation === "explicit" && this.normalizedSkillPath) {
      turnInput.push({
        type: "skill",
        name: testCase.skill,
        path: this.normalizedSkillPath(testCase.skill),
      });
    }
    if (!input && testCase) turnInput.push({ type: "text", text: testCase.input });

    const sections = [thread.developerInstructions];
    if (thread.history.length > 0) {
      sections.push(`Prior turns in this isolated session:\n${thread.history.map((item, idx) => `[Turn ${idx + 1}]\nUser: ${item.user}\nAssistant: ${item.assistant}`).join("\n\n")}`);
    }
    const userTextParts = [];
    for (const part of turnInput) {
      if (part?.type === "skill" && part.path && existsSync(part.path)) {
        const body = readFileSync(part.path, "utf8");
        sections.push(`<host_loaded_skill name="${part.name}">\n${body}\n</host_loaded_skill>`);
      } else if (part?.type === "text" && typeof part.text === "string") {
        userTextParts.push(part.text);
      }
    }
    const userText = userTextParts.join("\n");
    sections.push(`User request:\n${userText}`);
    if (schema) {
      sections.push(`Return ONLY a single JSON object matching this JSON Schema (no markdown fences):\n${JSON.stringify(schema)}`);
    }

    const prompt = sections.filter(Boolean).join("\n\n");
    const invocation = buildTrialCommand({
      provider: this.provider,
      model: this.requestedModel,
      root: thread.cwd,
      sandbox: thread.sandbox,
      allowShell: thread.sandbox !== "read-only",
      reviewing: Boolean(schema),
      schema,
      prompt,
    });

    const run = await new Promise((resolve, reject) => {
      const child = this.spawnImpl(invocation.command, invocation.args, {
        cwd: thread.cwd,
        env: invocation.env,
        stdio: ["pipe", "pipe", "pipe"],
      });
      this.activeChildren.add(child);
      let stdout = "";
      let stderr = "";
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill("SIGTERM");
      }, this.timeoutMs);
      child.stdout.on("data", (chunk) => { stdout += chunk; });
      child.stderr.on("data", (chunk) => { stderr += chunk; });
      child.on("error", (error) => {
        clearTimeout(timer);
        this.activeChildren.delete(child);
        reject(error);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        this.activeChildren.delete(child);
        resolve({ exitCode: code, stdout, stderr, timedOut });
      });
      child.stdin.on("error", () => {});
      child.stdin.end(invocation.stdin);
    });

    if (run.timedOut) {
      throw new Error(`turn timeout after ${this.timeoutMs}ms`);
    }
    const observed = parseProviderTrialEvents(this.provider, run.stdout);
    const completed = observed.completed && run.exitCode === 0;
    thread.history.push({ user: userText, assistant: observed.final_answer });

    return {
      turn: {
        status: completed ? "completed" : "failed",
        items: [{ type: "agentMessage", text: observed.final_answer }],
        error: completed ? null : (observed.errors[0] ?? (run.stderr.trim() || `exit ${run.exitCode}`)),
      },
      events: normalizedValidationEvents(observed),
      evaluation_metadata: {
        provider: this.provider,
        requested_model: this.requestedModel,
        observed_model: observed.observed_model ?? this.requestedModel ?? null,
        reasoning_effort: "low",
        token_usage: observed.usage,
        model_reroutes: [],
      },
    };
  }

  close() {
    for (const child of this.activeChildren) {
      try {
        child.kill();
      } catch {
        // ignore already-exited child
      }
    }
    this.activeChildren.clear();
  }
}
