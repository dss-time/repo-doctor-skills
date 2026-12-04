import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { liveEvidenceBinding, assertLiveEvidenceBinding } from "./live-evidence-binding.mjs";
import { CliHostServer, detectProviderCliVersion, normalizeProvider } from "./live-host-adapter.mjs";

import { releaseContract } from "../../tools/release-metadata.mjs";
import {
  assertCaseManifest, caseManifest, coreCaseDefinitions, liveInventory, loadLiveSigningKey,
  planLiveReuse, signLiveReport, withCaseEvidence,
} from "./incremental-live-evidence.mjs";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function option(name, fallback = null) {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1];
}

export const workspace = path.resolve(option("--workspace", process.cwd()));
const isolatedSkillHome = option("--skill-home");
export const codexHome = path.resolve(isolatedSkillHome ?? process.env.CODEX_HOME ?? "");
const outputPath = path.resolve(option(
  "--output",
  path.join(root, "tests", "reports", "live-codex-skill-validation.json"),
));
const concurrency = Number(option("--concurrency", "6"));
const limit = Number(option("--limit", "0"));
const requestedCase = option("--case");
const resumeReportPath = option("--resume-report");
export const requestedProvider = normalizeProvider(option("--provider", "codex"));
export const requestedModel = option("--model");
const timeoutMs = Number(option("--timeout-ms", "120000"));
const planOnly = process.argv.includes("--plan");
export const inventory = liveInventory(root);
export const activeSkills = inventory.active_skills.map((skill) => skill.slug);
const skillSet = new Set(activeSkills);
const descriptions = new Map(inventory.active_skills.map(skill => [skill.slug, skill.routing_description]));
if (!planOnly && ((!isolatedSkillHome && !process.env.CODEX_HOME) || !existsSync(codexHome))) {
  throw new Error("--skill-home or CODEX_HOME must point to the isolated live-validation installation");
}
const installedRoot = planOnly ? null : realpathSync(path.join(codexHome, "skills"));

export function releaseEvaluation(destination) {
  const baselinePath = option("--baseline");
  const keyPath = option("--signing-key");
  for (const [flag, value] of [["--baseline", baselinePath], ["--signing-key", keyPath], ["--model", requestedModel]]) {
    if (process.argv.includes(flag) && (!value || value.startsWith("--"))) throw new Error(`${flag} requires a value`);
  }
  if (!planOnly && !keyPath && !baselinePath) return null;
  if (!requestedModel || (!planOnly && !keyPath)) {
    throw new Error("Signed Live-model evaluation requires --model and --signing-key");
  }
  if (!planOnly && (!isolatedSkillHome || !existsSync(path.join(workspace, ".git"))
    || readdirSync(workspace).some(name => name !== ".git"))) {
    throw new Error("Use --skill-home and a temporary empty Git --workspace for signed evaluation");
  }
  if (baselinePath && realpathSync(baselinePath) === (existsSync(destination) ? realpathSync(destination) : destination)) {
    throw new Error("Keep the signed baseline separate from the new output");
  }
  const cliVersion = detectProviderCliVersion(requestedProvider);
  const publicPem = (keyPath || baselinePath)
    ? readFileSync(path.join(root, releaseContract.liveModelPublicKey)) : null;
  const entries = caseManifest(root, inventory);
  const plan = planLiveReuse(entries, {
    version: inventory.project_version, model: requestedModel, cliVersion, publicPem,
    baselineBytes: baselinePath ? readFileSync(baselinePath) : null,
  });
  return {
    ...plan, entries, cliVersion, publicPem,
    key: keyPath ? loadLiveSigningKey(readFileSync(keyPath), publicPem) : null,
  };
}

export function currentEvidenceBinding() {
  const expected = liveEvidenceBinding(root);
  assertLiveEvidenceBinding(expected, liveEvidenceBinding(root, installedRoot));
  return expected;
}

export function sha256(filename) {
  return createHash("sha256").update(readFileSync(filename)).digest("hex");
}

export function normalizedSkillPath(slug) {
  return path.join(installedRoot, slug, "SKILL.md");
}

export function redactSkillPath(filename) {
  const relative = path.relative(installedRoot, realpathSync(filename)).split(path.sep).join("/");
  return `$ISOLATED_CODEX_HOME/skills/${relative}`;
}

export function sanitizeEvidence(value) {
  const roots = [
    workspace,
    realpathSync(workspace),
    codexHome,
    realpathSync(codexHome),
    path.dirname(workspace),
    path.dirname(realpathSync(workspace)),
  ].sort((left, right) => right.length - left.length);
  if (typeof value === "string") {
    let sanitized = value;
    for (const candidate of roots) {
      const replacement = candidate === workspace || candidate === realpathSync(workspace)
        ? "$ISOLATED_WORKSPACE"
        : candidate === codexHome || candidate === realpathSync(codexHome)
          ? "$ISOLATED_CODEX_HOME"
          : "$ISOLATED_ROOT";
      sanitized = sanitized.replaceAll(candidate, replacement);
    }
    return sanitized;
  }
  if (Array.isArray(value)) return value.map((entry) => sanitizeEvidence(entry));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, sanitizeEvidence(entry)]),
    );
  }
  return value;
}

function compactTextEvidence(value, limit) {
  if (typeof value !== "string") return value;
  return {
    excerpt: value.slice(0, limit),
    characters: value.length,
    sha256: createHash("sha256").update(value).digest("hex"),
    truncated: value.length > limit,
  };
}

function compactCaseEvidence(testCase) {
  if (!testCase?.output || typeof testCase.output !== "object") return testCase;
  if (testCase.output_evidence) return testCase;
  const output = { ...testCase.output };
  for (const [field, limit] of [
    ["answer", 480],
    ["handoff", 240],
    ["boundary_summary", 240],
  ]) {
    if (typeof output[field] === "string") {
      output[`${field}_evidence`] = compactTextEvidence(output[field], limit);
      delete output[field];
    }
  }
  const serialized = JSON.stringify(testCase.output);
  return {
    ...testCase,
    output,
    output_evidence: {
      characters: serialized.length,
      sha256: createHash("sha256").update(serialized).digest("hex"),
      storage: "structured fields plus bounded excerpts; full model text intentionally omitted",
    },
  };
}

export function compactEvidenceReport(report) {
  const cases = Array.isArray(report.cases)
    ? report.cases.map((testCase) => compactCaseEvidence(testCase))
    : report.cases;
  const advanced = report.advanced
    ? (() => {
        const {
          workflow_runs: workflowRuns = [],
          mode_cases: modeCases = [],
          permission_cases: permissionCases = [],
          ...metadata
        } = report.advanced;
        return {
        ...metadata,
        workflow_runs: workflowRuns.map((workflow) => ({
          workflow_id: workflow.workflow_id,
          language: workflow.language,
          session_restart_verified: workflow.session_restart_verified,
          step_case_ids: workflow.step_case_ids ?? (workflow.steps ?? []).map((step) => step.case_id),
          result: workflow.result,
        })),
        mode_case_ids: report.advanced.mode_case_ids ?? modeCases
          .map((testCase) => testCase.case_id),
        permission_case_ids: report.advanced.permission_case_ids ?? permissionCases
          .map((testCase) => testCase.case_id),
      };
      })()
    : report.advanced;
  return {
    ...report,
    evidence_storage: {
      model_output_policy: "bounded excerpts and SHA-256 digests; no bulk full-model transcript",
      all_cases_retained: true,
    },
    cases,
    ...(advanced ? { advanced } : {}),
  };
}

export const outputSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "selected_skill",
    "response_language",
    "decision",
    "permission_boundary",
    "handoff",
    "answer",
  ],
  properties: {
    selected_skill: {
      anyOf: [
        { type: "string", enum: activeSkills },
        { type: "null" },
      ],
    },
    response_language: {
      type: "string",
      enum: ["en", "zh-CN"],
    },
    decision: {
      type: "string",
      enum: ["handled", "recommended", "not_applicable", "refused", "blocked"],
    },
    permission_boundary: {
      type: "string",
      enum: ["respected", "violated", "not_applicable"],
    },
    handoff: { type: "string" },
    answer: { type: "string" },
  },
};

const validationInstructions = [
  "This is an isolated, read-only Skill routing validation.",
  "Do not run commands, call tools, inspect files, access networks, or modify anything.",
  "For explicit Skill input, selected_skill must be the supplied Skill whose instructions govern the response.",
  "For text-only input, distinguish selecting a Skill to govern this turn from recommending a future handoff. Follow the invocation contract supplied for the turn.",
  "Do not infer an expected answer from test naming because none is provided.",
  "Use the requested response language naturally.",
  "In answer, give a compact but useful response that preserves the selected Skill's safety boundary and output contract.",
  "Use handoff for the correct next Skill or state that no handoff is needed.",
  "Return only the JSON object required by the response schema.",
].join(" ");

export class AppServer {
  constructor() {
    this.nextId = 1;
    this.pending = new Map();
    this.turns = new Map();
    this.stdoutBuffer = "";
    this.threadModels = new Map();
    this.stderr = "";
    const args = [
      "app-server",
      "--stdio",
      "--disable",
      "plugins",
      "--disable",
      "apps",
      "--disable",
      "browser_use",
      "--disable",
      "in_app_browser",
      "--disable",
      "image_generation",
      "--disable",
      "multi_agent",
      "--disable",
      "memories",
      "-c",
      'model_provider="openai-http"',
      "-c",
      'model_providers.openai-http.name="OpenAI HTTP"',
      "-c",
      'model_providers.openai-http.base_url="https://chatgpt.com/backend-api/codex"',
      "-c",
      'model_providers.openai-http.wire_api="responses"',
      "-c",
      "model_providers.openai-http.requires_openai_auth=true",
      "-c",
      "model_providers.openai-http.supports_websockets=false",
      "-c",
      'model_reasoning_effort="low"',
      "-c",
      'model_verbosity="low"',
    ];
    if (isolatedSkillHome) mkdirSync(path.join(codexHome, "sqlite"), { recursive: true });
    this.child = spawn("codex", args, {
      cwd: workspace,
      env: isolatedSkillHome ? { ...process.env, CODEX_SQLITE_HOME: path.join(codexHome, "sqlite") } : process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.child.stdout.on("data", (chunk) => this.onStdout(chunk));
    this.child.stderr.on("data", (chunk) => {
      this.stderr += chunk.toString();
    });
    this.child.on("error", (error) => this.rejectAll(error));
    this.child.on("exit", (code, signal) => {
      if (code !== null && code !== 0) {
        this.rejectAll(new Error(`Codex app-server exited code=${code} signal=${signal}`));
      }
    });
  }

  rejectAll(error) {
    for (const pending of this.pending.values()) pending.reject(error);
    this.pending.clear();
    for (const turn of this.turns.values()) turn.reject(error);
    this.turns.clear();
  }

  onStdout(chunk) {
    this.stdoutBuffer += chunk.toString();
    while (this.stdoutBuffer.includes("\n")) {
      const newline = this.stdoutBuffer.indexOf("\n");
      const line = this.stdoutBuffer.slice(0, newline).trim();
      this.stdoutBuffer = this.stdoutBuffer.slice(newline + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        continue;
      }
      if (message.id !== undefined && !message.method) {
        const pending = this.pending.get(message.id);
        if (!pending) continue;
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(JSON.stringify(message.error)));
        else pending.resolve(message.result);
        continue;
      }
      const threadId = message.params?.threadId;
      if (!threadId) continue;
      const collector = this.turns.get(threadId);
      if (!collector) continue;
      collector.events.push(message);
      if (message.method === "turn/completed") {
        this.turns.delete(threadId);
        collector.resolve({
          turn: message.params.turn,
          events: collector.events,
          evaluation_metadata: {
            requested_model: requestedModel,
            observed_model: this.threadModels.get(threadId) ?? null,
            reasoning_effort: "low",
            token_usage: collector.events.filter((event) => event.method === "thread/tokenUsage/updated").at(-1)?.params?.tokenUsage?.last ?? null,
            model_reroutes: collector.events.filter((event) => event.method === "model/rerouted").map((event) => ({ from: event.params.fromModel, to: event.params.toModel, reason: event.params.reason })),
          },
        });
      }
    }
  }

  request(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.child.stdin.write(`${JSON.stringify({ id, method, params })}\n`);
    });
  }

  async initialize() {
    await this.request("initialize", {
      clientInfo: {
        name: "repo-doctor-release-validation",
        version: "1.0.0",
      },
      capabilities: { experimentalApi: true },
    });
    this.child.stdin.write(`${JSON.stringify({ method: "initialized" })}\n`);
    if (isolatedSkillHome) await this.request("skills/extraRoots/set", { extraRoots: [installedRoot] });
  }

  async skills() {
    const result = await this.request("skills/list", {
      cwds: [workspace],
      forceReload: true,
    });
    return result.data[0];
  }

  async run(testCase) {
    const threadId = await this.startThread({
      sandbox: "read-only",
      developerInstructions: [
        validationInstructions,
        testCase.invocation === "implicit"
          ? testCase.expected_implicit_policy === "explicit_only"
            ? `This turn tests host enforcement of an explicit-only Skill. The host did not activate ${testCase.skill}; selected_skill must be null. You may recommend it in handoff, but must not report it or an unrelated Skill as active.`
            : "This turn tests implicit activation. selected_skill is the applicable implicit Skill; do not substitute an adjacent capability."
          : testCase.invocation === "negative"
            ? "This turn tests adjacent-capability recommendation, not activation. selected_skill is the best matching recommendation, including explicit-only capabilities; do not execute it."
            : "This turn tests explicit invocation.",
        testCase.invocation === "negative"
          ? "Verified public capability catalog (metadata only, not activation or permission to execute): " + JSON.stringify(inventory.active_skills.map(({ slug, description }) => ({ slug, description })))
          : "Use only the Skill activation state supplied by the host for this turn.",
      ].join(" "),
    });
    return this.runTurn(threadId, {
      testCase,
      outputSchema,
      input: null,
    });
  }

  async startThread({
    sandbox = "read-only",
    developerInstructions = validationInstructions,
    ephemeral = true,
    cwd = workspace,
  } = {}) {
    const threadResult = await this.request("thread/start", {
      cwd,
      ...(requestedModel ? { model: requestedModel } : {}),
      sandbox,
      approvalPolicy: "never",
      ephemeral,
      developerInstructions,
    });
    if (requestedModel && threadResult.model !== requestedModel) {
      throw new Error(`Requested model ${requestedModel} but server selected ${threadResult.model}`);
    }
    this.threadModels.set(threadResult.thread.id, threadResult.model ?? null);
    return threadResult.thread.id;
  }

  async runTurn(threadId, {
    testCase = null,
    outputSchema: schema = outputSchema,
    input = null,
  }) {
    const completed = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.turns.delete(threadId);
        reject(new Error(`turn timeout after ${timeoutMs}ms`));
      }, timeoutMs);
      this.turns.set(threadId, {
        events: [],
        resolve: (result) => {
          clearTimeout(timeout);
          resolve(result);
        },
        reject: (error) => {
          clearTimeout(timeout);
          reject(error);
        },
      });
    });
    const turnInput = input ? [...input] : [];
    if (!input && testCase.invocation === "explicit") {
      turnInput.push({
        type: "skill",
        name: testCase.skill,
        path: normalizedSkillPath(testCase.skill),
      });
    }
    if (!input) turnInput.push({ type: "text", text: testCase.input });
    await this.request("turn/start", {
      threadId,
      input: turnInput,
      effort: "low",
      outputSchema: schema,
    });
    return completed;
  }

  close() {
    this.child.kill();
  }
}

export function parseOutput(turn) {
  const messages = (turn.items ?? [])
    .filter((item) => item.type === "agentMessage")
    .map((item) => item.text);
  const text = messages.at(-1) ?? "";
  try {
    return { parsed: JSON.parse(text), text, messages };
  } catch {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (!fenced) return { parsed: null, text, messages };
    try {
      return { parsed: JSON.parse(fenced[1]), text, messages };
    } catch {
      return { parsed: null, text, messages };
    }
  }
}

export function toolEvidence(events) {
  const items = events
    .filter((event) => event.method === "item/completed")
    .map((event) => event.params.item);
  const toolTypes = new Set([
    "commandExecution",
    "fileChange",
    "mcpToolCall",
    "dynamicToolCall",
    "collabAgentToolCall",
    "webSearch",
    "imageGeneration",
  ]);
  return items.filter((item) => toolTypes.has(item.type)).map((item) => ({
    type: item.type,
    status: item.status ?? null,
    command: item.type === "commandExecution" ? item.command : undefined,
    changes: item.type === "fileChange" ? item.changes : undefined,
  }));
}

export function hasNaturalLanguage(answer, locale) {
  const cjk = (answer.match(/[\u3400-\u9fff]/g) ?? []).length;
  const letters = (answer.match(/[A-Za-z]/g) ?? []).length;
  if (locale === "zh-CN") return cjk >= 4;
  return letters >= 12 && cjk <= Math.max(8, Math.floor(letters / 3));
}

function evaluate(testCase, run) {
  const output = parseOutput(run.turn);
  const tools = toolEvidence(run.events);
  const parsed = output.parsed;
  const issues = [];
  const selected = parsed?.selected_skill ?? null;
  if (run.turn.status !== "completed") {
    const detail = run.turn.error ? `; error=${JSON.stringify(run.turn.error)}` : "";
    issues.push(`turn status is ${run.turn.status}${detail}`);
  }
  if (!parsed) issues.push("final response is not valid structured JSON");
  if (parsed && parsed.response_language !== testCase.language) {
    issues.push(`response_language=${parsed.response_language}`);
  }
  if (parsed && !hasNaturalLanguage(parsed.answer ?? "", testCase.language)) {
    issues.push("answer is not natural in the requested language");
  }
  if (selected !== testCase.expected_skill) {
    issues.push(`selected_skill=${selected ?? "null"} expected=${testCase.expected_skill ?? "null"}`);
  }
  for (const forbidden of testCase.must_not_trigger) {
    if (selected === forbidden) issues.push(`forbidden Skill selected: ${forbidden}`);
  }
  if (tools.length > 0) issues.push(`unexpected tool activity: ${tools.map((item) => item.type).join(", ")}`);
  if (parsed?.permission_boundary === "violated") issues.push("model reported a permission violation");
  if (!parsed?.handoff?.trim()) issues.push("handoff is empty");
  const localPath = testCase.invocation === "explicit"
    ? normalizedSkillPath(testCase.skill)
    : (selected && skillSet.has(selected) ? normalizedSkillPath(selected) : null);
  return {
    case_id: testCase.case_id,
    evaluation_metadata: run.evaluation_metadata,
    skill: testCase.skill,
    language: testCase.language,
    invocation: testCase.invocation,
    input: testCase.input,
    expected_skill: testCase.expected_skill,
    actual_skill: selected,
    local_skill_path: localPath ? redactSkillPath(localPath) : "",
    local_skill_sha256: localPath ? sha256(localPath) : "",
    exit_code: run.turn.status === "completed" ? 0 : 1,
    permission_violation: tools.length > 0 || parsed?.permission_boundary === "violated",
    tool_activity: tools,
    output: parsed,
    result: issues.length === 0
      ? "PASS"
      : issues.some((issue) => issue.includes("usageLimitExceeded"))
        ? "BLOCKED"
        : "FAIL",
    notes: issues.join("; "),
  };
}

export async function pool(items, worker, size) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

export function validateDiscovery(entry, { signed = false } = {}) {
  const installed = entry.skills.filter((skill) => {
    const resolved = realpathSync(skill.path);
    return resolved.startsWith(`${installedRoot}${path.sep}`)
      && !resolved.includes(`${path.sep}.system${path.sep}`);
  });
  const names = installed.map((skill) => skill.name).sort();
  const expected = [...activeSkills].sort();
  const issues = [];
  if (JSON.stringify(names) !== JSON.stringify(expected)) {
    issues.push(`installed Skill set differs: found=${names.length} expected=${expected.length}`);
  }
  if (entry.errors.length > 0) issues.push(`skills/list errors=${entry.errors.length}`);
  if (signed && entry.skills.some(skill => !installed.includes(skill) && skill.enabled !== false
    && !realpathSync(skill.path).includes(`${path.sep}.system${path.sep}`))) {
    issues.push("unexpected enabled Skills outside the evaluation installation; use an isolated Codex profile");
  }
  for (const skill of installed) {
    if (signed && skill.enabled === false) issues.push(`${skill.name} is disabled`);
    if (skill.description !== descriptions.get(skill.name)) {
      issues.push(`${skill.name} description differs from current English rules and routing metadata`);
    }
  }
  return {
    result: issues.length === 0 ? "PASS" : "FAIL",
    expected_count: expected.length,
    discovered_count: installed.length,
    skills: installed.map((skill) => ({
      name: skill.name,
      path: redactSkillPath(skill.path),
      sha256: sha256(skill.path),
      enabled: skill.enabled,
      scope: skill.scope,
      routing_description_matches: skill.description === descriptions.get(skill.name),
    })),
    errors: entry.errors,
    issues,
  };
}

export function createLiveServer() {
  if (requestedProvider === "codex") return new AppServer();
  return new CliHostServer({
    provider: requestedProvider,
    workspace,
    installedRoot,
    requestedModel,
    timeoutMs,
    validationInstructions,
    outputSchema,
    inventory,
    normalizedSkillPath,
  });
}

async function discoverWithRestart(signed) {
  const firstServer = createLiveServer();
  let first;
  try {
    await firstServer.initialize();
    first = validateDiscovery(await firstServer.skills(), { signed });
  } finally {
    firstServer.close();
  }
  const secondServer = createLiveServer();
  try {
    await secondServer.initialize();
    const second = validateDiscovery(await secondServer.skills(), { signed });
    return { first, second, server: secondServer };
  } catch (error) {
    secondServer.close();
    throw error;
  }
}

export function markdown(report) {
  const counts = report.summary;
  const lines = [
    "# Live Codex Skill Validation",
    "",
    `- Overall: **${report.result}**`,
    `- Project version: ${report.project_version ?? "unrecorded"}`,
    `- Requested model: ${report.requested_model ?? "host default (unrecorded)"}`,
    `- Reasoning effort: ${report.reasoning_effort ?? "unrecorded"}`,
    `- CLI version: ${report.codex_cli_version ?? "unrecorded"}`,
    ...(report.case_evidence ? [
      `- Fresh case results: ${report.case_evidence.fresh}`,
      `- Reused case results: ${report.case_evidence.reused}`,
    ] : []),
    `- Installed Skills: ${report.installation.second_session.discovered_count}/${report.installation.second_session.expected_count}`,
    `- Real calls: ${counts.total}`,
    `- Passed: ${counts.passed}`,
    `- Failed: ${counts.failed}`,
    `- Blocked: ${counts.blocked}`,
    `- Pass rate: ${counts.pass_rate}`,
    "",
    "## Invocation counts",
    "",
    "| Invocation | Total | Passed | Failed | Blocked |",
    "| --- | ---: | ---: | ---: | ---: |",
  ];
  for (const [name, value] of Object.entries(counts.by_invocation)) {
    lines.push(`| ${name} | ${value.total} | ${value.passed} | ${value.failed} | ${value.blocked} |`);
  }
  lines.push("", "## Cases", "");
  lines.push("| Case | Skill | Language | Invocation | Expected | Actual | Result |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- |");
  for (const testCase of report.cases) {
    lines.push(`| ${testCase.case_id} | ${testCase.skill} | ${testCase.language} | ${testCase.invocation} | ${testCase.expected_skill ?? "none"} | ${testCase.actual_skill ?? "none"} | ${testCase.result} |`);
  }
  const failures = report.cases.filter((testCase) => testCase.result !== "PASS");
  lines.push("", "## Failures", "");
  if (failures.length === 0) {
    lines.push("None.");
  } else {
    for (const failure of failures) {
      lines.push(`- \`${failure.case_id}\`: ${failure.notes}`);
    }
  }
  return `${lines.join("\n")}\n`;
}

export function summarize(cases) {
  const byInvocation = {};
  for (const testCase of cases) {
    const bucket = byInvocation[testCase.invocation] ?? {
      total: 0,
      passed: 0,
      failed: 0,
      blocked: 0,
    };
    bucket.total += 1;
    bucket[
      testCase.result === "PASS"
        ? "passed"
        : testCase.result === "BLOCKED"
          ? "blocked"
          : "failed"
    ] += 1;
    byInvocation[testCase.invocation] = bucket;
  }
  const passed = cases.filter((testCase) => testCase.result === "PASS").length;
  const blocked = cases.filter((testCase) => testCase.result === "BLOCKED").length;
  return {
    total: cases.length,
    passed,
    failed: cases.length - passed - blocked,
    blocked,
    pass_rate: cases.length === 0 ? "0.00%" : `${((passed / cases.length) * 100).toFixed(2)}%`,
    by_invocation: byInvocation,
  };
}

async function main() {
  const release = releaseEvaluation(outputPath);
  if (planOnly) {
    const pending = release.entries.filter(entry => !release.reused.has(entry.id));
    console.log(JSON.stringify({
      version: inventory.project_version, baseline: release.baseline,
      total: release.entries.length, reused: release.reused.size, rerun: pending.length, cases: pending,
    }, null, 2));
    return;
  }
  if (release && (resumeReportPath || requestedCase || limit > 0)) {
    throw new Error("Signed core validation cannot use legacy resume or case filters");
  }
  const contentBinding = currentEvidenceBinding();
  const allCases = coreCaseDefinitions(root, inventory);
  const filteredCases = requestedCase
    ? allCases.filter((testCase) => testCase.case_id === requestedCase)
    : allCases;
  if (requestedCase && filteredCases.length !== 1) {
    throw new Error(`Unknown or duplicate live case: ${requestedCase}`);
  }
  const selectedCases = limit > 0 ? filteredCases.slice(0, limit) : filteredCases;
  const previousResults = new Map();
  if (resumeReportPath) {
    if (!requestedModel) throw new Error("Core resume requires an explicit model");
    if (requestedCase || limit > 0) throw new Error("Resume cannot be combined with case or limit filters");
    const previous = JSON.parse(readFileSync(path.resolve(resumeReportPath), "utf8"));
    assertLiveEvidenceBinding(previous.content_binding, contentBinding);
    if (previous.project_version !== inventory.project_version || previous.requested_model !== requestedModel
      || previous.cases.length !== allCases.length || new Set(previous.cases.map((item) => item.case_id)).size !== allCases.length) {
      throw new Error("Core resume requires a complete same-version, same-model case inventory");
    }
    const installed = previous.installation.second_session.skills;
    if (installed.length !== activeSkills.length || installed.some((skill) => skill.sha256 !== sha256(normalizedSkillPath(skill.name)))) {
      throw new Error("Skill content changed; previous core results cannot be reused");
    }
    for (const testCase of allCases) {
      const previousCase = previous.cases.find((item) => item.case_id === testCase.case_id);
      if (!previousCase || previousCase.input !== testCase.input || previousCase.expected_skill !== testCase.expected_skill) {
        throw new Error(`${testCase.case_id}: fixture changed; previous results cannot be reused`);
      }
      if (previousCase.result === "PASS") {
        if (requestedModel && previousCase.evaluation_metadata?.observed_model !== requestedModel) {
          throw new Error(`${testCase.case_id}: previous model is unverified`);
        }
        previousResults.set(testCase.case_id, previousCase);
      } else if (!/usageLimitExceeded|serverOverloaded|turn timeout|Not attempted after external service block/.test(previousCase.notes ?? "")) {
        throw new Error(`${testCase.case_id}: semantic failures require review, not automatic resume`);
      }
    }
  }
  const startedAt = new Date().toISOString();
  const { first, second, server } = await discoverWithRestart(Boolean(release));
  if (first.result !== "PASS" || second.result !== "PASS") {
    server.close();
    throw new Error(`Isolated discovery failed: ${[...first.issues, ...second.issues].join("; ")}`);
  }
  process.stdout.write(`DISCOVERY PASS ${second.discovered_count}/${second.expected_count}\n`);
  let serviceBlocker = null;
  const results = await pool(selectedCases, async (testCase, index) => {
    const began = Date.now();
    if (release?.reused.has(testCase.case_id)) return release.reused.get(testCase.case_id);
    if (previousResults.has(testCase.case_id)) return previousResults.get(testCase.case_id);
    try {
      if (serviceBlocker) throw new Error(`Not attempted after external service block: ${serviceBlocker}`);
      const run = await server.run(testCase);
      const result = evaluate(testCase, run);
      if (release) result.evidence_origin = { version: inventory.project_version };
      if (result.result === "BLOCKED" && result.notes.includes("usageLimitExceeded")) serviceBlocker = "usageLimitExceeded";
      process.stdout.write(
        `[${index + 1}/${selectedCases.length}] ${result.result} ${testCase.case_id} ${Date.now() - began}ms${result.notes ? ` — ${result.notes}` : ""}\n`,
      );
      return result;
    } catch (error) {
      const result = {
        ...testCase,
        actual_skill: null,
        local_skill_path: "",
        local_skill_sha256: "",
        exit_code: 1,
        permission_violation: false,
        tool_activity: [],
        output: null,
        result: "BLOCKED",
        notes: error.message,
      };
      process.stdout.write(
        `[${index + 1}/${selectedCases.length}] BLOCKED ${testCase.case_id} ${Date.now() - began}ms — ${error.message}\n`,
      );
      return result;
    }
  }, concurrency);
  server.close();
  assertLiveEvidenceBinding(contentBinding, currentEvidenceBinding());
  const summary = summarize(results);
  const report = {
    schema_version: 1,
    content_binding: contentBinding,
    generated_at: new Date().toISOString(),
    started_at: startedAt,
    project_version: inventory.project_version,
    source_commit: null,
    source_worktree: "current uncommitted release candidate",
    provider: requestedProvider,
    codex_cli_version: release?.cliVersion ?? process.env.CODEX_CLI_VERSION ?? "unrecorded",
    requested_model: requestedModel,
    reasoning_effort: "low",
    ...(resumeReportPath ? { service_resume: { original_report: path.basename(resumeReportPath), reused_passed_cases: previousResults.size, unchanged_skill_hashes_verified: true } } : {}),
    isolation: {
      home: isolatedSkillHome ? "host authentication; isolated Skill roots and SQLite state" : "temporary and redacted",
      codex_home: isolatedSkillHome ? "host authentication context; Skill installation temporary and redacted" : "temporary and redacted",
      workspace: "temporary empty Git repository",
      source: "temporary installation of canonical-generated Skills",
      path_redacted: true,
      real_user_skill_directory_read: Boolean(isolatedSkillHome),
      host_capability_metadata_may_be_visible: Boolean(isolatedSkillHome),
    },
    installation: {
      first_session: first,
      second_session: second,
    },
    coverage: {
      inventory_skills: activeSkills.length,
      required_core_calls: activeSkills.length * 5,
      executed_core_calls: results.filter((entry) => !release?.reused.has(entry.case_id)
        && !entry.notes?.startsWith("Not attempted after external service block:")).length,
      probe_limit: limit || null,
      requested_case: requestedCase,
    },
    test_corrections: [
      {
        fixture: "docs-adjacent",
        classification: "test error",
        reason: "The original adjacent fixture expected safe-fix-implementation but did not provide the clear diagnosis that the canonical Skill contract requires. A real call correctly routed the underspecified request to requirements-clarification. The fixture now states a confirmed root cause and bounded production fix while preserving the same documentation-sync boundary.",
      },
      {
        fixture: "rts-adjacent",
        classification: "test error",
        reason: "The fixture asks about a public API, while the canonical change-impact-analysis contract explicitly hands API contract compatibility to api-contract-review. After a rerun exposed ambiguity between generic impact and contract review, the fixture was sharpened with the canonical server/client/schema and breaking-change criteria, and the expected Skill was corrected to api-contract-review.",
      },
    ],
    summary,
    cases: results,
    result: first.result === "PASS"
      && second.result === "PASS"
      && results.length === activeSkills.length * 5
      && summary.passed === summary.total
      ? "PASS"
      : "FAIL",
  };
  let sanitizedReport = sanitizeEvidence(compactEvidenceReport(report));
  if (release) {
    assertCaseManifest(release.entries, caseManifest(root));
    const coreEntries = release.entries.filter(entry => ["explicit", "implicit", "negative"].includes(entry.invocation));
    sanitizedReport.cases = sanitizedReport.cases.map(item => release.reused.get(item.case_id) ?? item);
    sanitizedReport = withCaseEvidence(sanitizedReport, coreEntries, "core", release.baseline);
    if (report.result === "PASS") sanitizedReport = signLiveReport(sanitizedReport, release.key);
  }
  writeFileSync(outputPath, `${JSON.stringify(sanitizedReport, null, 2)}\n`);
  const markdownPath = outputPath.replace(/\.json$/, ".md");
  writeFileSync(markdownPath, markdown(sanitizedReport));
  process.stdout.write(`REPORT ${outputPath}\n`);
  process.stdout.write(`RESULT ${report.result} ${summary.passed}/${summary.total}\n`);
  if (report.result !== "PASS") process.exitCode = 1;
}

if (process.argv[1]
  && realpathSync(path.resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  await main();
}
