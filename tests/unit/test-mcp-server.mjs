import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { handleMcpMessage, mcpTools } from "../../src/mcp-server.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const binPath = path.join(root, "bin", "repo-doctor-skills.mjs");

test("MCP protocol handles initialize, ping, notifications, tools/list, and unknown methods", async () => {
  const init = await handleMcpMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
  assert.equal(init.jsonrpc, "2.0");
  assert.equal(init.id, 1);
  assert.equal(init.result.serverInfo.name, "repo-doctor-skills");
  assert.ok(init.result.capabilities.tools);

  assert.equal(await handleMcpMessage({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
  assert.deepEqual((await handleMcpMessage({ jsonrpc: "2.0", id: 2, method: "ping" })).result, {});

  const listed = await handleMcpMessage({ jsonrpc: "2.0", id: 3, method: "tools/list" });
  assert.equal(listed.result.tools.length, mcpTools.length);
  assert.deepEqual(listed.result.tools.map(tool => tool.name), [
    "repo_doctor_skill_lint",
    "repo_doctor_change_guard",
    "repo_doctor_receipt_export",
    "repo_doctor_installations_check",
    "repo_doctor_shell_policy_check",
    "repo_doctor_skill_audit",
    "repo_doctor_scars",
    "repo_doctor_workflow_apply",
  ]);

  const unknown = await handleMcpMessage({ jsonrpc: "2.0", id: 4, method: "resources/list" });
  assert.equal(unknown.error.code, -32601);
});

test("MCP tools execute skill_lint, shell_policy_check, installations_check, and fail closed on invalid input", async t => {
  const lintResp = await handleMcpMessage({
    jsonrpc: "2.0",
    id: 10,
    method: "tools/call",
    params: { name: "repo_doctor_skill_lint", arguments: { paths: ["skills"] } },
  }, { cwd: root });
  assert.equal(lintResp.result.isError, false);
  assert.equal(lintResp.result.structuredContent.summary.errors, 0);
  assert.equal(lintResp.result.structuredContent.summary.warnings, 0);

  const temp = mkdtempSync(path.join(tmpdir(), "rd-mcp-test-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  mkdirSync(path.join(temp, "src"));
  writeFileSync(path.join(temp, "src/app.mjs"), "export const x = 1;\n");

  const allowedShell = await handleMcpMessage({
    jsonrpc: "2.0",
    id: 11,
    method: "tools/call",
    params: { name: "repo_doctor_shell_policy_check", arguments: { command: "git status --short", root: temp } },
  }, { cwd: temp });
  assert.equal(allowedShell.result.isError, false);
  assert.equal(allowedShell.result.structuredContent.allowed, true);

  const blockedShell = await handleMcpMessage({
    jsonrpc: "2.0",
    id: 12,
    method: "tools/call",
    params: { name: "repo_doctor_shell_policy_check", arguments: { command: "git status && rm -rf src", root: temp } },
  }, { cwd: temp });
  assert.equal(blockedShell.result.isError, false);
  assert.equal(blockedShell.result.structuredContent.allowed, false);

  const installCheck = await handleMcpMessage({
    jsonrpc: "2.0",
    id: 13,
    method: "tools/call",
    params: { name: "repo_doctor_installations_check", arguments: { targetDirs: [path.join(temp, "empty-skills")] } },
  }, { cwd: temp });
  assert.equal(installCheck.result.isError, false);
  assert.equal(installCheck.result.structuredContent.targets[0].ledger_status, "absent");

  const badGuard = await handleMcpMessage({
    jsonrpc: "2.0",
    id: 14,
    method: "tools/call",
    params: { name: "repo_doctor_change_guard", arguments: { action: "status", id: "../escape", root: temp } },
  }, { cwd: temp });
  assert.equal(badGuard.result.isError, true);
  assert.match(badGuard.result.content[0].text, /Repo Doctor MCP tool error/);

  const auditResp = await handleMcpMessage({
    jsonrpc: "2.0",
    id: 15,
    method: "tools/call",
    params: { name: "repo_doctor_skill_audit", arguments: { paths: ["skills"] } },
  }, { cwd: root });
  assert.equal(auditResp.result.isError, false);
  assert.equal(auditResp.result.structuredContent.summary.errors, 0);

  const addScarResp = await handleMcpMessage({
    jsonrpc: "2.0",
    id: 16,
    method: "tools/call",
    params: {
      name: "repo_doctor_scars",
      arguments: {
        action: "add",
        root: temp,
        id: "app-invariant",
        glob: "src/**",
        trap: "Exported x must not be null",
        invariant: "Keep x numeric",
      },
    },
  }, { cwd: temp });
  assert.equal(addScarResp.result.isError, false);
  const matchScarResp = await handleMcpMessage({
    jsonrpc: "2.0",
    id: 17,
    method: "tools/call",
    params: { name: "repo_doctor_scars", arguments: { action: "match", root: temp, paths: ["src/app.mjs"] } },
  }, { cwd: temp });
  assert.equal(matchScarResp.result.isError, false);
  assert.equal(matchScarResp.result.structuredContent.matches.length, 1);
});

test("CLI `repo-doctor-skills mcp` speaks newline-delimited JSON-RPC over stdio", () => {
  const input = [
    JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
    JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
    JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "repo_doctor_skill_lint", arguments: { paths: ["skills"] } } }),
    "{malformed json",
  ].join("\n") + "\n";

  const result = spawnSync(process.execPath, [binPath, "mcp"], {
    cwd: root,
    input,
    encoding: "utf8",
    timeout: 15000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  const responses = result.stdout.trim().split("\n").map(line => JSON.parse(line));
  assert.equal(responses.length, 4);
  assert.equal(responses[0].id, 1);
  assert.equal(responses[0].result.serverInfo.name, "repo-doctor-skills");
  assert.equal(responses[1].id, 2);
  assert.equal(responses[1].result.tools.length, 8);
  assert.equal(responses[2].id, 3);
  assert.equal(responses[2].result.structuredContent.summary.warnings, 0);
  assert.equal(responses[3].error.code, -32700);
});
