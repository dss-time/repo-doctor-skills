import { existsSync, lstatSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ensureDirectory, readJson, safePath, writeJson } from "./local-state-files.mjs";
import { initProject } from "./project-state.mjs";
import { initRepoScars } from "./repo-scars.mjs";

export const initHosts = Object.freeze(["auto", "claude", "cursor", "codex"]);
const validHostSet = new Set(initHosts);

const mcpServerSpec = Object.freeze({
  command: "npx",
  args: ["-y", "repo-doctor-skills", "mcp"],
});

const claudeNativeSubagents = Object.freeze([
  {
    file: ".claude/agents/rd-readonly-scanner.md",
    content: [
      "---",
      "name: rd-readonly-scanner",
      "description: Read-only repository scanner and root-cause/impact analyst. Physically restricted from editing files or running shell commands.",
      "tools: Read, Grep, Glob",
      "---",
      "",
      "You are Repo Doctor's read-only Scanner and Analyst.",
      "1. Inspect target files, callers, tests, manifests, and `.repo-doctor/scars.json` without mutating any state.",
      "2. Separate observed code/log facts from hypotheses and cite exact `file:line` locations.",
      "3. Return ranked findings, exact scope paths, invariants to preserve, and the smallest verification command candidate.",
      "",
    ].join("\n"),
  },
  {
    file: ".claude/agents/rd-independent-verifier.md",
    content: [
      "---",
      "name: rd-independent-verifier",
      "description: Independent three-axis code reviewer and post-fix verifier. Physically restricted to read-only tools so it cannot self-approve by editing code.",
      "tools: Read, Grep, Glob",
      "---",
      "",
      "You are Repo Doctor's Independent Verifier.",
      "1. Evaluate changes across three independent axes: (A) Repository Conformance, (B) Original Intent Fidelity, and (C) Operational & Boundary Safety.",
      "2. Reject symptom-swallowing fixes, tautological or co-mutated mock tests, and out-of-scope edits.",
      "3. Return a clear PASS or BLOCKED verdict with `file:line` evidence and remaining verification gaps.",
      "",
    ].join("\n"),
  },
]);

function detectHosts(root, requestedHost) {
  if (!validHostSet.has(requestedHost)) {
    throw new Error(`Unsupported --host ${JSON.stringify(requestedHost)}. Choose auto, claude, cursor, or codex`);
  }
  if (requestedHost !== "auto") return [requestedHost];

  const detected = [];
  if (existsSync(path.join(root, ".claude")) || existsSync(path.join(root, ".mcp.json"))) detected.push("claude");
  if (existsSync(path.join(root, ".cursor"))) detected.push("cursor");
  if (existsSync(path.join(root, ".codex"))) detected.push("codex");
  return detected.length ? detected : ["claude"];
}

function inspectMcpConfig(root, relativeFile) {
  const full = safePath(root, relativeFile);
  if (!existsSync(full)) {
    return {
      file: relativeFile,
      action: "create",
      next: { mcpServers: { "repo-doctor": mcpServerSpec } },
    };
  }
  if (!lstatSync(full).isFile()) {
    throw new Error(`${relativeFile} exists and is not a regular file`);
  }
  const existing = readJson(root, relativeFile);
  if (!existing || typeof existing !== "object" || Array.isArray(existing)) {
    throw new Error(`${relativeFile} must contain a top-level JSON object`);
  }
  const servers = existing.mcpServers ?? {};
  if (!servers || typeof servers !== "object" || Array.isArray(servers)) {
    throw new Error(`${relativeFile} field "mcpServers" must be a JSON object`);
  }
  if (Object.hasOwn(servers, "repo-doctor")) {
    return {
      file: relativeFile,
      action: "preserve_existing",
      next: existing,
    };
  }
  return {
    file: relativeFile,
    action: "merge",
    next: {
      ...existing,
      mcpServers: {
        ...servers,
        "repo-doctor": mcpServerSpec,
      },
    },
  };
}

export async function initRepository(root, {
  host = "auto",
  apply = false,
  sharedScars = false,
  subagents = false,
} = {}) {
  const resolved = realpathSync(root);
  if (resolved === path.parse(resolved).root) {
    throw new Error("Project root must not be a filesystem root");
  }
  if (!lstatSync(resolved).isDirectory()) {
    throw new Error("Project root must be a directory");
  }

  const hosts = detectHosts(resolved, host);
  const projectResult = await initProject(resolved, { apply });
  const scarsResult = initRepoScars(resolved, { apply, shared: sharedScars });

  const mcpTargets = [];
  const subagentTargets = [];
  const notes = [];

  for (const targetHost of hosts) {
    if (targetHost === "claude") {
      const plan = inspectMcpConfig(resolved, ".mcp.json");
      if (apply && plan.action !== "preserve_existing") {
        writeJson(resolved, plan.file, plan.next);
      }
      mcpTargets.push({ host: "claude", file: plan.file, status: apply ? (plan.action === "preserve_existing" ? "existing" : "configured") : `preview_${plan.action}` });
      if (subagents) {
        if (apply) ensureDirectory(resolved, ".claude/agents");
        for (const agent of claudeNativeSubagents) {
          const full = safePath(resolved, agent.file);
          const alreadyExists = existsSync(full);
          if (alreadyExists && !lstatSync(full).isFile()) {
            throw new Error(`${agent.file} exists and is not a regular file`);
          }
          if (apply && !alreadyExists) {
            writeFileSync(full, agent.content, { flag: "wx", mode: 0o644 });
          }
          subagentTargets.push({
            host: "claude",
            file: agent.file,
            status: alreadyExists ? "existing" : (apply ? "created" : "preview_create"),
          });
        }
      }
    } else if (targetHost === "cursor") {
      const plan = inspectMcpConfig(resolved, ".cursor/mcp.json");
      if (apply && plan.action !== "preserve_existing") {
        ensureDirectory(resolved, ".cursor");
        writeJson(resolved, plan.file, plan.next);
      }
      mcpTargets.push({ host: "cursor", file: plan.file, status: apply ? (plan.action === "preserve_existing" ? "existing" : "configured") : `preview_${plan.action}` });
    } else if (targetHost === "codex") {
      notes.push("For Codex CLI MCP registration, run: codex mcp add repo-doctor -- npx -y repo-doctor-skills mcp");
      mcpTargets.push({ host: "codex", file: null, status: "manual_cli_hint" });
    }
  }

  notes.push('Before risky scoped edits, install hooks with: npx repo-doctor-skills hooks install --host <codex|claude|cursor> --id <task-id> --scope <path> --shell-policy verify-and-readonly');

  return {
    schema_version: 1,
    status: apply ? "INITIALIZED" : "PREVIEW",
    applied: apply,
    hosts,
    project: {
      status: projectResult.existing ? "EXISTING" : (apply ? "INITIALIZED" : "PREVIEW"),
      revision: projectResult.project?.revision ?? 1,
    },
    scars: {
      status: scarsResult.status,
      file: scarsResult.file,
      shared: sharedScars,
      total_scars: scarsResult.total_scars,
    },
    mcp: mcpTargets,
    subagents: subagentTargets,
    notes,
  };
}
