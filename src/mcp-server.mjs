import { createRequire } from "node:module";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runChangeGuard } from "./change-guard.mjs";
import { isSafeReadOnlyShellCommand } from "./guard-hooks.mjs";
import { applyIsolatedWorkflow } from "./guarded-workflow.mjs";
import { targetFromAgent } from "./install.mjs";
import { inspectInstallations } from "./installation-state.mjs";
import { addRepoScar, listRepoScars, matchRepoScars, removeRepoScar } from "./repo-scars.mjs";
import { auditSkills } from "./skill-audit.mjs";
import { lintSkills } from "./skill-lint.mjs";
import { buildVerificationReceipt, renderVerificationReceipt } from "./verification-receipt.mjs";
import { bundledSkillsRoot, workspaceRuntime } from "./workspace-runtime.mjs";

const require = createRequire(import.meta.url);
const { version } = require("../package.json");
const protocolVersion = "2024-11-05";
const maxMessageBytes = 1024 * 1024;

export const mcpTools = Object.freeze([
  {
    name: "repo_doctor_skill_lint",
    description: "Lint one or more SKILL.md files or directories offline for frontmatter, token budgets, routing overlaps, and unbounded effect warnings.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        paths: { type: "array", items: { type: "string" }, description: "Paths or directories to scan (defaults to ['.'])." },
        cwd: { type: "string", description: "Working directory for resolving relative paths." },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "repo_doctor_change_guard",
    description: "Run local advisory Change Guard operations (begin, check, or status) for a Git worktree without mutating tracked files or staging area.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["action", "id"],
      properties: {
        action: { type: "string", enum: ["begin", "check", "status"] },
        id: { type: "string", description: "Change Guard baseline/task identifier." },
        root: { type: "string", description: "Target repository root (defaults to current working directory)." },
        scope: { type: "array", items: { type: "string" }, description: "Slash-separated repository-relative scope paths (used with begin)." },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: "repo_doctor_receipt_export",
    description: "Build and render a PR Verification Receipt (markdown or json) from local Change Guard and optional task state evidence without writing files.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["id"],
      properties: {
        id: { type: "string", description: "Change Guard task identifier." },
        root: { type: "string", description: "Target repository root (defaults to current working directory)." },
        format: { type: "string", enum: ["markdown", "json"], description: "Receipt output format (defaults to markdown)." },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "repo_doctor_installations_check",
    description: "Inspect installed Repo Doctor Skills across target directories to detect drift, duplicates, or retired legacy Skills.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        targetDirs: { type: "array", items: { type: "string" }, description: "Explicit target skill directories to inspect." },
        cwd: { type: "string", description: "Working directory for resolving relative target paths." },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "repo_doctor_shell_policy_check",
    description: "Check whether a shell command is permitted by Repo Doctor's verify-and-readonly Hook allowlist for a worktree.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["command"],
      properties: {
        command: { type: "string", description: "Shell command string to inspect." },
        root: { type: "string", description: "Target repository root (defaults to current working directory)." },
        toolCwd: { type: "string", description: "Command working directory (defaults to root)." },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "repo_doctor_skill_audit",
    description: "Audit SKILL.md collections or installed agent Skill directories offline for supply-chain security risks, hidden prompt-injection Unicode, cross-library routing collisions, and per-turn context token tax.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        paths: { type: "array", items: { type: "string" }, description: "Directories or SKILL.md paths to audit." },
        installed: { type: "boolean", description: "Audit auto-discovered installed agent Skill directories when true." },
        cwd: { type: "string", description: "Working directory for resolving relative paths." },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "repo_doctor_scars",
    description: "Query or manage path-scoped Repo Scars (.repo-doctor/scars.json) so historical traps and invariants wake up only when matching files are touched (zero global context bloat).",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["match", "list", "add", "remove"] },
        root: { type: "string", description: "Target repository root (defaults to current working directory)." },
        paths: { type: "array", items: { type: "string" }, description: "Repository-relative file or directory paths to match (required for match)." },
        id: { type: "string", description: "Scar identifier (required for add and remove)." },
        glob: { type: "string", description: "Repository-relative POSIX glob pattern (required for add)." },
        trap: { type: "string", description: "Concise historical bug or failure trap (required for add)." },
        invariant: { type: "string", description: "Invariant to preserve when editing matching paths (required for add)." },
        verify: { type: "string", description: "Optional minimal verification command hint." },
        severity: { type: "string", enum: ["critical", "high", "medium"] },
        shared: { type: "boolean", description: "Unignore scars.json in .repo-doctor/.gitignore for team Git sharing." },
        replace: { type: "boolean", description: "Replace an existing scar with the same id." },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: "repo_doctor_workflow_apply",
    description: "Preview or surgically backport a verified isolated worktree fix into the original (potentially dirty) worktree with hunk-level zero-overlap checks, preserving the Git index and unrelated uncommitted user edits.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["id"],
      properties: {
        id: { type: "string", description: "Isolated workflow task identifier." },
        root: { type: "string", description: "Original target repository root (defaults to current working directory)." },
        worktree: { type: "string", description: "Optional explicit path to the isolated candidate worktree." },
        apply: { type: "boolean", description: "Preview when false (default); apply clean hunks or save .patch fallback when true." },
        allowUnverified: { type: "boolean", description: "Allow backporting without a fresh passed workflow verify record (defaults to false)." },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
]);

function requireObject(value, label) {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object`);
  }
  return value;
}

function resolveDir(base, candidate) {
  return path.resolve(base, typeof candidate === "string" && candidate.trim() ? candidate : ".");
}

async function callTool(name, rawArgs, { cwd = process.cwd(), home = homedir(), env = process.env } = {}) {
  const args = requireObject(rawArgs, "arguments");
  if (name === "repo_doctor_skill_lint") {
    const scanCwd = resolveDir(cwd, args.cwd);
    const paths = Array.isArray(args.paths) && args.paths.length ? args.paths : ["."];
    if (paths.some(item => typeof item !== "string")) throw new Error("paths must be an array of strings");
    const report = lintSkills(paths, scanCwd);
    return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }], structuredContent: report, isError: false };
  }
  if (name === "repo_doctor_change_guard") {
    if (typeof args.action !== "string" || !["begin", "check", "status"].includes(args.action)) {
      throw new Error("action must be begin, check, or status");
    }
    if (typeof args.id !== "string" || !args.id) throw new Error("id is required");
    const scope = args.scope === undefined ? [] : args.scope;
    if (!Array.isArray(scope) || scope.some(item => typeof item !== "string")) {
      throw new Error("scope must be an array of strings");
    }
    const root = resolveDir(cwd, args.root);
    const report = runChangeGuard(root, args.action, { id: args.id, scope });
    return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }], structuredContent: report, isError: false };
  }
  if (name === "repo_doctor_receipt_export") {
    if (typeof args.id !== "string" || !args.id) throw new Error("id is required");
    const format = args.format ?? "markdown";
    if (!["markdown", "json"].includes(format)) throw new Error("format must be markdown or json");
    const root = resolveDir(cwd, args.root);
    const receipt = await buildVerificationReceipt(root, args.id);
    const rendered = renderVerificationReceipt(receipt, format);
    return {
      content: [{ type: "text", text: rendered }],
      structuredContent: format === "json" ? receipt : { format, markdown: rendered },
      isError: false,
    };
  }
  if (name === "repo_doctor_installations_check") {
    const baseCwd = resolveDir(cwd, args.cwd);
    if (args.targetDirs !== undefined && (!Array.isArray(args.targetDirs) || args.targetDirs.some(item => typeof item !== "string"))) {
      throw new Error("targetDirs must be an array of strings");
    }
    const runtime = await workspaceRuntime();
    const targets = args.targetDirs?.length
      ? args.targetDirs
      : [
          path.join(baseCwd, ".agents", "skills"),
          path.join(baseCwd, ".codex", "skills"),
          path.join(baseCwd, ".claude", "skills"),
          targetFromAgent("shared", env, home),
          targetFromAgent("codex", env, home),
          targetFromAgent("claude", env, home),
        ].filter(Boolean);
    const unique = [...new Set(targets.map(item => path.resolve(baseCwd, item)))];
    const report = inspectInstallations({
      targets: unique.map((directory, index) => ({ label: `target-${index + 1}`, path: directory })),
      activeSlugs: [...runtime.inventory.keys()],
      sourceRoot: bundledSkillsRoot(),
    });
    return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }], structuredContent: report, isError: false };
  }
  if (name === "repo_doctor_shell_policy_check") {
    if (typeof args.command !== "string") throw new Error("command must be a string");
    const root = resolveDir(cwd, args.root);
    const toolCwd = args.toolCwd ? resolveDir(root, args.toolCwd) : root;
    const allowed = isSafeReadOnlyShellCommand(args.command, root, toolCwd);
    const result = { command: args.command, policy: "verify-and-readonly", allowed };
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: result, isError: false };
  }
  if (name === "repo_doctor_skill_audit") {
    const scanCwd = resolveDir(cwd, args.cwd);
    const installed = args.installed === true;
    const paths = args.paths === undefined ? (installed ? [] : ["."]) : args.paths;
    if (!Array.isArray(paths) || paths.some(item => typeof item !== "string")) {
      throw new Error("paths must be an array of strings");
    }
    if (installed && args.paths !== undefined && paths.length > 0) {
      throw new Error("Pass either installed: true or paths, not both");
    }
    const report = auditSkills(paths, { cwd: scanCwd, home, env, installed });
    return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }], structuredContent: report, isError: false };
  }
  if (name === "repo_doctor_scars") {
    const root = resolveDir(cwd, args.root);
    if (args.action === "list") {
      const report = listRepoScars(root);
      return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }], structuredContent: report, isError: false };
    }
    if (args.action === "match") {
      if (!Array.isArray(args.paths) || !args.paths.length || args.paths.some(item => typeof item !== "string")) {
        throw new Error("paths must be a non-empty array of repository-relative strings");
      }
      const report = matchRepoScars(root, args.paths);
      return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }], structuredContent: report, isError: false };
    }
    if (args.action === "add") {
      const report = addRepoScar(root, {
        id: args.id,
        glob: args.glob,
        trap: args.trap,
        invariant: args.invariant,
        verify: args.verify ?? null,
        severity: args.severity ?? "high",
        shared: args.shared === true,
        replace: args.replace === true,
      });
      return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }], structuredContent: report, isError: false };
    }
    if (args.action === "remove") {
      const report = removeRepoScar(root, args.id);
      return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }], structuredContent: report, isError: false };
    }
    throw new Error("action must be match, list, add, or remove");
  }
  if (name === "repo_doctor_workflow_apply") {
    if (typeof args.id !== "string" || !args.id) throw new Error("id is required");
    const root = resolveDir(cwd, args.root);
    const worktree = typeof args.worktree === "string" && args.worktree.trim() ? resolveDir(cwd, args.worktree) : null;
    const report = applyIsolatedWorkflow(root, {
      id: args.id,
      worktree,
      apply: args.apply === true,
      allowUnverified: args.allowUnverified === true,
    });
    return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }], structuredContent: report, isError: false };
  }
  throw new Error(`Unknown tool: ${name}`);
}

function errorResponse(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

export async function handleMcpMessage(message, context = {}) {
  if (!message || typeof message !== "object" || Array.isArray(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return errorResponse(message?.id ?? null, -32600, "Invalid JSON-RPC 2.0 request");
  }
  const hasId = Object.hasOwn(message, "id");
  const { id, method, params } = message;

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }
  if (!hasId) return null;

  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: "repo-doctor-skills", version },
      },
    };
  }
  if (method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }
  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: mcpTools } };
  }
  if (method === "tools/call") {
    try {
      const callParams = requireObject(params, "params");
      if (typeof callParams.name !== "string" || !callParams.name) {
        return errorResponse(id, -32602, "Tool name is required");
      }
      const result = await callTool(callParams.name, callParams.arguments, context);
      return { jsonrpc: "2.0", id, result };
    } catch (error) {
      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: `Repo Doctor MCP tool error: ${error.message}` }], isError: true },
      };
    }
  }
  return errorResponse(id, -32601, `Method not found: ${method}`);
}

export async function startMcpServer({ stdin = process.stdin, stdout = process.stdout, cwd = process.cwd(), home = homedir(), env = process.env } = {}) {
  let buffer = "";
  const emit = payload => {
    if (payload) stdout.write(JSON.stringify(payload) + "\n");
  };
  const processLine = async line => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      emit(errorResponse(null, -32700, "Parse error"));
      return;
    }
    emit(await handleMcpMessage(parsed, { cwd, home, env }));
  };

  for await (const chunk of stdin) {
    buffer += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
    if (Buffer.byteLength(buffer) > maxMessageBytes) {
      emit(errorResponse(null, -32600, "Message exceeds size limit"));
      buffer = "";
      continue;
    }
    let newlineIndex = buffer.indexOf("\n");
    while (newlineIndex >= 0) {
      const line = buffer.slice(0, newlineIndex);
      buffer = buffer.slice(newlineIndex + 1);
      await processLine(line);
      newlineIndex = buffer.indexOf("\n");
    }
  }
  if (buffer.trim()) await processLine(buffer);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await startMcpServer();
}
