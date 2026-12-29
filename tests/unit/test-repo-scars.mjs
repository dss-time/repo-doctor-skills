import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  addRepoScar,
  applyIsolatedWorkflow,
  handleGuardHook,
  initRepository,
  installGuardHooks,
  isolateWorkflow,
  listRepoScars,
  matchRepoScars,
  matchScarGlob,
  removeRepoScar,
  runChangeGuard,
  verifyWorkflow,
  buildVerificationReceipt,
  renderVerificationReceipt,
} from "../../src/index.mjs";

const cli = fileURLToPath(new URL("../../bin/repo-doctor-skills.mjs", import.meta.url));
const runCli = (cwd, ...args) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8", timeout: 20000 });
const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, "-c", "core.hooksPath=.disabled-hooks", ...args], { encoding: "utf8" });

test("matchScarGlob supports directory prefixes, **, *, ?, and {a,b} alternatives safely", () => {
  assert.equal(matchScarGlob("src/auth", "src/auth/token.ts"), true);
  assert.equal(matchScarGlob("src/auth", "src/auth-extra/token.ts"), false);
  assert.equal(matchScarGlob("src/auth/**", "src/auth/oauth/refresh.mjs"), true);
  assert.equal(matchScarGlob("src/auth/**", "src/auth"), true);
  assert.equal(matchScarGlob("packages/*/{api,rpc}/*.ts", "packages/core/rpc/client.ts"), true);
  assert.equal(matchScarGlob("packages/*/{api,rpc}/*.ts", "packages/core/db/client.ts"), false);
  assert.equal(matchScarGlob("**/*.sql", "migrations/001_init.sql"), true);
  assert.equal(matchScarGlob("**/*.sql", "init.sql"), true);
  assert.throws(() => matchScarGlob("../escape/**", "src/a.js"), /Invalid scar glob/);
  assert.throws(() => matchScarGlob("src/**", "../escape.js"), /Path must stay within/);
});

test("Repo Scars store path-scoped invariants, wake up only matching paths, and enforce security boundaries", t => {
  const root = mkdtempSync(path.join(tmpdir(), "rd-scars-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  assert.equal(listRepoScars(root).total_scars, 0);
  assert.equal(matchRepoScars(root, ["src/auth/session.mjs"]).status, "no_matches");

  const added = addRepoScar(root, {
    id: "auth-token-race",
    glob: "src/auth/**",
    trap: "Concurrent refresh invalidates active sibling session tokens",
    invariant: "Acquire per-session refresh lock before rotating token",
    verify: "node --test tests/auth-race.test.mjs",
    severity: "critical",
  });
  assert.equal(added.status, "added");
  assert.equal(readFileSync(path.join(root, ".repo-doctor/.gitignore"), "utf8"), "*\n");

  addRepoScar(root, {
    id: "windows-realpath",
    glob: "src/guard-hooks.mjs",
    trap: "Case-alias path bypass on Windows",
    invariant: "Compare realpathSync.native against worktree root",
    severity: "high",
    shared: true,
  });
  const ignoreText = readFileSync(path.join(root, ".repo-doctor/.gitignore"), "utf8");
  assert.match(ignoreText, /!scars\.json/);

  // Unrelated path wakes up zero scars (zero global context bloat)
  const unrelated = matchRepoScars(root, ["docs/README.md", "src/ui/button.tsx"]);
  assert.equal(unrelated.status, "no_matches");
  assert.equal(unrelated.matches.length, 0);

  // Matching path wakes up only the matching scar
  const matched = matchRepoScars(root, ["src/auth/login.mjs", "docs/README.md"]);
  assert.equal(matched.status, "matched");
  assert.equal(matched.matches.length, 1);
  assert.equal(matched.matches[0].id, "auth-token-race");
  assert.deepEqual(matched.matches[0].matched_paths, ["src/auth/login.mjs"]);

  // Duplicate without --replace is rejected; --replace updates cleanly
  assert.throws(() => addRepoScar(root, {
    id: "auth-token-race",
    glob: "src/auth/**",
    trap: "Duplicate",
    invariant: "Preserve lock",
  }), /already exists/);

  const updated = addRepoScar(root, {
    id: "auth-token-race",
    glob: "src/auth/**",
    trap: "Updated trap note",
    invariant: "Preserve idempotency window",
    replace: true,
  });
  assert.equal(updated.status, "updated");

  // Credentials and invalid IDs are rejected before touching disk
  const secret = "ghp_" + "B".repeat(40);
  assert.throws(() => addRepoScar(root, {
    id: "leaked-secret",
    glob: "src/**",
    trap: `Token ${secret}`,
    invariant: "Never persist secrets",
  }), /credentials/);

  const removed = removeRepoScar(root, "windows-realpath");
  assert.equal(removed.status, "removed");
  assert.equal(listRepoScars(root).total_scars, 1);
});

test("CLI `init` previews safely and merges MCP configuration without overwriting user servers", async t => {
  const root = mkdtempSync(path.join(tmpdir(), "rd-init-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "demo", scripts: { test: "node --test" } }));
  mkdirSync(path.join(root, ".cursor"));
  writeFileSync(path.join(root, ".cursor/mcp.json"), JSON.stringify({
    mcpServers: {
      "existing-server": { command: "node", args: ["custom.js"] },
    },
  }, null, 2));

  const preview = runCli(root, "init");
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /init preview/);
  assert.equal(existsSync(path.join(root, ".repo-doctor")), false);

  const applied = await initRepository(root, { host: "auto", apply: true, sharedScars: true });
  assert.equal(applied.status, "INITIALIZED");
  assert.ok(applied.hosts.includes("cursor"));
  const claudeInit = await initRepository(root, { host: "claude", apply: true, subagents: true });
  assert.equal(claudeInit.subagents.length, 2);
  assert.match(readFileSync(path.join(root, ".claude/agents/rd-independent-verifier.md"), "utf8"), /tools: Read, Grep, Glob/);
  const cursorMcp = JSON.parse(readFileSync(path.join(root, ".cursor/mcp.json"), "utf8"));
  assert.deepEqual(cursorMcp.mcpServers["existing-server"], { command: "node", args: ["custom.js"] });
  assert.deepEqual(cursorMcp.mcpServers["repo-doctor"], { command: "npx", args: ["-y", "repo-doctor-skills", "mcp"] });
  assert.equal(existsSync(path.join(root, ".repo-doctor/scars.json")), true);
  assert.match(readFileSync(path.join(root, ".repo-doctor/.gitignore"), "utf8"), /!scars\.json/);

  // CLI scars subcommands round-trip cleanly
  assert.equal(runCli(root, "scars", "add", "--id", "db-tx", "--glob", "src/db/**", "--trap", "Nested transaction deadlock", "--invariant", "Use single outer transaction").status, 0);
  const cliMatch = runCli(root, "scars", "match", "--path", "src/db/pool.ts");
  assert.equal(cliMatch.status, 0);
  assert.match(cliMatch.stdout, /db-tx/);
});

test("Tree-hash bound verification receipt flips to STALE (edited_after_verify) after post-verify edits and Hooks wake up matching scars", async t => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "rd-tree-receipt-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  git(root, "init", "-q");
  mkdirSync(path.join(root, "src"));
  writeFileSync(path.join(root, "src/core.mjs"), "export const v = 1;\n");
  writeFileSync(path.join(root, "README.md"), "docs\n");
  git(root, "add", ".");
  git(root, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "commit", "-qm", "init");

  addRepoScar(root, {
    id: "core-abi",
    glob: "src/core.mjs",
    trap: "Exported v must stay numeric",
    invariant: "Keep v a finite number",
  });
  installGuardHooks(root, { host: "claude", id: "fix-core", scope: ["src/core.mjs"], shellPolicy: "verify-and-readonly" });

  writeFileSync(path.join(root, "src/core.mjs"), "export const v = 2;\n");

  // PostToolUse automatically injects the matching Scar Alert for src/core.mjs
  const postEvent = await handleGuardHook("claude", "post", root, "fix-core", ["src/core.mjs"], {
    cwd: root,
    tool_name: "Edit",
    tool_input: { file_path: "src/core.mjs" },
  });
  const postContext = postEvent?.hookSpecificOutput?.additionalContext ?? "";
  assert.match(postContext, /Repo Doctor Scar Alert/);
  assert.match(postContext, /core-abi/);

  // Verify passes and binds exact tree digest
  const verified = verifyWorkflow(root, "fix-core", [process.execPath, "-e", "process.exit(0)"]);
  assert.equal(verified.status, "passed");

  const freshReceipt = await buildVerificationReceipt(root, "fix-core");
  assert.equal(freshReceipt.verification_evidence.status, "passed");
  assert.equal(freshReceipt.verification_evidence.workflow_verification.tree_digest_matched, true);
  assert.equal(freshReceipt.verification_evidence.workflow_verification.stale_reason, null);
  assert.match(renderVerificationReceipt(freshReceipt, "markdown"), /Workflow verify: passed · exit code: 0 · tree digest matched: yes/);

  // Editing 1 byte after verify immediately invalidates the receipt to STALE (edited_after_verify)
  writeFileSync(path.join(root, "src/core.mjs"), "export const v = 3;\n");
  const staleReceipt = await buildVerificationReceipt(root, "fix-core");
  assert.equal(staleReceipt.verification_evidence.status, "STALE");
  assert.equal(staleReceipt.verification_evidence.workflow_verification.status, "stale");
  assert.equal(staleReceipt.verification_evidence.workflow_verification.stale_reason, "edited_after_verify");
  assert.equal(staleReceipt.verification_evidence.workflow_verification.tree_digest_matched, false);
  assert.match(renderVerificationReceipt(staleReceipt, "markdown"), /Workflow verify: stale \(edited_after_verify\)/);
});

test("Surgical `workflow apply` backports verified fixes into a dirty worktree without clobbering user edits and saves a .patch on overlapping hunks", async t => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "rd-surgical-apply-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  git(root, "init", "-q");
  mkdirSync(path.join(root, "src"));
  mkdirSync(path.join(root, "tests"));
  writeFileSync(path.join(root, "src/calc.mjs"), [
    "export function header() { return 'v1'; }",
    "",
    "",
    "",
    "",
    "export function divide(a, b) { return a / b; }",
    "",
  ].join("\n"));
  writeFileSync(path.join(root, "src/wip.mjs"), "export const wip = 1;\n");
  git(root, "add", ".");
  git(root, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "commit", "-qm", "init");

  // User has staged changes AND unstaged dirty changes in wip.mjs, plus non-overlapping unstaged edits at top of calc.mjs!
  writeFileSync(path.join(root, "src/wip.mjs"), "export const wip = 'staged-user-work';\n");
  git(root, "add", "src/wip.mjs");
  writeFileSync(path.join(root, "src/wip.mjs"), "export const wip = 'unstaged-user-work';\n");
  const indexBefore = readFileSync(path.join(root, ".git/index"));

  // Isolate calc.mjs + tests/
  const isolated = await isolateWorkflow(root, { id: "div-fix", scope: ["src/calc.mjs", "tests"] });
  t.after(() => rmSync(path.dirname(isolated.worktree), { recursive: true, force: true }));

  // While isolated fix is running, user edits line 1 of src/calc.mjs in their dirty main worktree!
  writeFileSync(path.join(root, "src/calc.mjs"), [
    "export function header() { return 'user-dirty-header'; }",
    "",
    "",
    "",
    "",
    "export function divide(a, b) { return a / b; }",
    "",
  ].join("\n"));

  // Candidate fixes line 6 of src/calc.mjs AND adds a new regression test file tests/div.test.mjs
  writeFileSync(path.join(isolated.worktree, "src/calc.mjs"), [
    "export function header() { return 'v1'; }",
    "",
    "",
    "",
    "",
    "export function divide(a, b) { if (b === 0) throw new RangeError('zero'); return a / b; }",
    "",
  ].join("\n"));
  mkdirSync(path.join(isolated.worktree, "tests"), { recursive: true });
  writeFileSync(path.join(isolated.worktree, "tests/div.test.mjs"), "import { divide } from '../src/calc.mjs';\nif (divide(6, 2) !== 3) process.exit(1);\n");

  // Unverified candidate is refused by default
  assert.throws(() => applyIsolatedWorkflow(root, { id: "div-fix", apply: true }), /Refusing to backport unverified candidate/);

  // Verify passes in isolated worktree
  assert.equal(verifyWorkflow(isolated.worktree, "div-fix", [process.execPath, "tests/div.test.mjs"]).status, "passed");

  // Preview reports clean non-overlapping hunks without writing to root
  const preview = applyIsolatedWorkflow(root, { id: "div-fix", apply: false });
  assert.equal(preview.status, "preview_clean");
  assert.equal(existsSync(path.join(root, "tests/div.test.mjs")), false);

  // The original project may tighten its policy after a successful preview.
  const profile = JSON.parse(runCli(root, "project", "init", "--apply", "--json").stdout).project;
  const config = path.join(root, ".repo-doctor/project.json");
  const beforePolicyChange = readFileSync(path.join(root, "src/calc.mjs"));
  for (const protectedPath of ["src/calc.mjs", "tests"]) {
    writeFileSync(config, JSON.stringify({
      ...profile, change_guard: { schema_version: 1, protected_paths: [protectedPath] },
    }));
    for (const apply of [false, true]) {
      assert.throws(() => applyIsolatedWorkflow(root, {
        id: "div-fix", apply, allowUnverified: apply,
      }), /protected path/);
    }
    assert.deepEqual(readFileSync(path.join(root, "src/calc.mjs")), beforePolicyChange);
    assert.equal(existsSync(path.join(root, "tests/div.test.mjs")), false);
    assert.deepEqual(readFileSync(path.join(root, ".git/index")), indexBefore);
  }
  writeFileSync(config, JSON.stringify(profile));

  // Apply merges line 6 fix + new test file while preserving user's dirty line 1, wip.mjs, and .git/index!
  const applied = applyIsolatedWorkflow(root, { id: "div-fix", apply: true });
  assert.equal(applied.status, "applied");
  const mergedCalc = readFileSync(path.join(root, "src/calc.mjs"), "utf8");
  assert.match(mergedCalc, /user-dirty-header/);
  assert.match(mergedCalc, /RangeError\('zero'\)/);
  assert.equal(existsSync(path.join(root, "tests/div.test.mjs")), true);
  assert.equal(readFileSync(path.join(root, "src/wip.mjs"), "utf8"), "export const wip = 'unstaged-user-work';\n");
  assert.deepEqual(readFileSync(path.join(root, ".git/index")), indexBefore);

  // Now simulate an overlapping hunk conflict on the exact same line: saves .patch without clobbering user file!
  writeFileSync(path.join(root, "src/calc.mjs"), [
    "export function header() { return 'user-dirty-header'; }",
    "",
    "",
    "",
    "",
    "export function divide(a, b) { return 'user-concurrent-edit-on-same-line'; }",
    "",
  ].join("\n"));
  const conflictResult = applyIsolatedWorkflow(root, { id: "div-fix", apply: true });
  assert.equal(conflictResult.status, "conflict_saved_patch");
  assert.equal(conflictResult.patch_file, ".repo-doctor/patches/div-fix.patch");
  assert.match(readFileSync(path.join(root, "src/calc.mjs"), "utf8"), /user-concurrent-edit-on-same-line/);
  assert.match(readFileSync(path.join(root, ".repo-doctor/patches/div-fix.patch"), "utf8"), /RangeError/);
});
