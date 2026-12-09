import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { recommendedSkills } from "../../src/install.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const releaseContract = JSON.parse(readFileSync(path.join(root, "tools", "release-contract.json"), "utf8"));
const expectedFullCount = releaseContract.packs.reduce((sum, pack) => sum + pack.activeSkillCount, 0);
const expectedRecommendedCount = recommendedSkills.length;
const tempRoot = mkdtempSync(path.join(tmpdir(), "repo-doctor-npm-tarball-"));

function runNpm(args, options) {
  if (process.env.npm_execpath) return spawnSync(process.execPath, [process.env.npm_execpath, ...args], options);
  return spawnSync("npm", args, options);
}

function parsePackReport(output) {
  const lines = output.split(/\r?\n/);
  const jsonStart = lines.findIndex((line) => line.trim() === "[");
  assert.notEqual(jsonStart, -1, `npm pack did not emit a JSON report:\n${output}`);
  return JSON.parse(lines.slice(jsonStart).join("\n"));
}

const consumer = path.join(tempRoot, "consumer");
const installedBin = path.join(consumer, "node_modules", "repo-doctor-skills", "bin", "repo-doctor-skills.mjs");
const commandTimeout = 60000;

function consumerOptions(env = {}, timeout = commandTimeout) {
  return {
    cwd: consumer,
    encoding: "utf8",
    timeout,
    env: {
      ...process.env,
      HOME: path.join(tempRoot, "home"),
      ...(process.platform === "win32" ? { USERPROFILE: path.join(tempRoot, "home") } : {}),
      npm_config_cache: path.join(tempRoot, "npm-cache"),
      npm_config_update_notifier: "false",
      // The tarball must install and run without reaching a registry.
      npm_config_offline: "true",
      npm_config_audit: "false",
      npm_config_fund: "false",
      CODEX_HOME: "",
      AGENTS_HOME: "",
      ...env,
    },
  };
}

function checkProcess(result, label, timeout) {
  assert.ok(!result.error, `${label} failed (timeout ${timeout} ms): ${result.error?.message ?? ""}\n${result.stderr ?? ""}`);
  assert.equal(result.signal, null, `${label} terminated by ${result.signal}`);
  return result;
}

function installTarball(tarball) {
  mkdirSync(consumer);
  writeFileSync(path.join(consumer, "package.json"), JSON.stringify({ name: "packed-cli-test-consumer", private: true }));
  const timeout = 120000;
  const result = checkProcess(runNpm(["install", "--no-save", "--package-lock=false", tarball], consumerOptions({}, timeout)),
    "Offline npm tarball install", timeout);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.ok(existsSync(installedBin), "npm install did not install the CLI entry point");
  const shim = process.platform === "win32" ? "repo-doctor-skills.cmd" : "repo-doctor-skills";
  assert.ok(existsSync(path.join(consumer, "node_modules", ".bin", shim)), "npm install did not create the CLI shim");
}

function runPackedCli(args, env = {}) {
  // Exercise the installed package for every case without repeatedly invoking npm's installer.
  return checkProcess(spawnSync(process.execPath, [installedBin, ...args], consumerOptions(env)),
    `Packed CLI ${args[0]}`, commandTimeout);
}

function installedCount(target) {
  return readdirSync(target, { withFileTypes: true }).filter((entry) => entry.isDirectory()).length;
}

let testFailed = false;
try {
  const packed = runNpm(["pack", "--json", "--pack-destination", tempRoot], {
    cwd: root,
    encoding: "utf8",
    timeout: 30000,
    env: { ...process.env, npm_config_cache: path.join(tempRoot, "pack-cache"), npm_config_update_notifier: "false" },
  });
  assert.equal(packed.status, 0, packed.stderr || packed.stdout);
  const packReport = parsePackReport(packed.stdout);
  assert.equal(packReport.length, 1);
  assert.equal(packReport[0].name, "repo-doctor-skills");
  assert.equal(packReport[0].version, releaseContract.projectVersion);
  const tarball = path.join(tempRoot, packReport[0].filename);
  assert.ok(existsSync(tarball));

  const entries = execFileSync("tar", ["-tzf", tarball], { encoding: "utf8" }).trim().split(/\r?\n/);
  for (const required of [
    "package/bin/repo-doctor-skills.mjs",
    "package/src/install.mjs",
    "package/src/project-conventions.mjs",
    "package/src/change-guard.mjs",
    "package/src/verification-receipt.mjs",
    "package/src/skill-lint.mjs",
    "package/package-assets/skill-lint-yaml/index.js",
    "package/package-assets/skill-lint-yaml/LICENSE",
    "package/package.json",
    "package/README.md",
    "package/LICENSE",
  ]) assert.ok(entries.includes(required), `tarball missing ${required}`);
  assert.ok(entries.some((entry) => entry.startsWith("package/package-assets/skills/")), "tarball missing packaged Skill assets");
  for (const entry of entries) {
    assert.doesNotMatch(entry, /(?:^|\/)(?:\.git|\.github|tests?|tools|evals|benchmarks?|dist|node_modules|\.npmrc)(?:\/|$)/);
  }

  execFileSync("tar", ["-xzf", tarball, "-C", tempRoot]);
  const extracted = path.join(tempRoot, "package");
  assert.ok(existsSync(extracted));
  const packedPackage = JSON.parse(readFileSync(path.join(extracted, "package.json"), "utf8"));
  assert.deepEqual(packedPackage.bin, { "repo-doctor-skills": "bin/repo-doctor-skills.mjs" });
  for (const relative of entries.filter((entry) => entry.startsWith("package/") && !entry.endsWith("/"))) {
    const filename = path.join(tempRoot, relative);
    if (!statSync(filename).isFile()) continue;
    const content = readFileSync(filename);
    const text = content.toString("utf8");
    assert.doesNotMatch(text, /\/Users\/[A-Za-z0-9._-]+\/|\/home\/[A-Za-z0-9._-]+\/|[A-Za-z]:\\Users\\/);
    assert.doesNotMatch(text, /(?:npm_[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/);
  }

  installTarball(tarball);
  // Smoke-test the npm-generated command on each platform, including the Windows .cmd shim.
  const version = checkProcess(runNpm(["exec", "--no", "--", "repo-doctor-skills", "--version"], consumerOptions()),
    "Installed CLI via npm exec", commandTimeout);
  assert.equal(version.status, 0, version.stderr || version.stdout);
  assert.equal(version.stdout.trim(), releaseContract.projectVersion);

  const help = runPackedCli(["--help"]);
  assert.equal(help.status, 0, help.stderr || help.stdout);
  assert.match(help.stdout, /repo-doctor-skills install/);
  assert.match(help.stdout, /repo-doctor-skills receipt export/);
  assert.match(help.stdout, /repo-doctor-skills skills lint/);

  const externalSkill = path.join(tempRoot, "external-skill");
  mkdirSync(externalSkill);
  writeFileSync(path.join(externalSkill, "SKILL.md"),
    "---\nname: external-skill\ndescription: >-\n  Use when supplied meeting notes need a summary of decisions and open questions.\n  Do not use for planning a meeting without notes.\n---\nReturn a concise summary.\n");
  const lint = runPackedCli(["skills", "lint", externalSkill, "--strict", "--json"]);
  assert.equal(lint.status, 0, lint.stderr || lint.stdout);
  assert.deepEqual(JSON.parse(lint.stdout).summary, { files: 1, errors: 0, warnings: 0 });

  const projectTarget = path.join(tempRoot, "project-state");
  mkdirSync(projectTarget);
  const runState = (args) => {
    const result = runPackedCli(args.includes("--json") ? args : [...args, "--json"]);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return JSON.parse(result.stdout);
  };
  assert.equal(runState(["project", "conventions", "--root", projectTarget]).sample_count, 0);
  assert.equal(runState(["project", "init", "--root", projectTarget]).status, "PREVIEW");
  assert.equal(existsSync(path.join(projectTarget, ".repo-doctor")), false);
  assert.equal(runState(["project", "init", "--root", projectTarget, "--apply"]).applied, true);
  assert.equal(runState(["project", "check", "--root", projectTarget]).status, "CURRENT");
  assert.equal(runState(["task", "create", "--root", projectTarget, "--id", "packed-task", "--goal", "Verify packed state", "--acceptance", "state-ready", "--skill", "safe-fix-implementation"]).revision, 1);
  assert.equal(runState(["task", "list", "--root", projectTarget]).tasks.length, 1);
  assert.equal(runState(["task", "resume", "--root", projectTarget, "--id", "packed-task"]).requires_host_revalidation, true);

  execFileSync("git", ["init", "-q"], { cwd: projectTarget });
  assert.equal(runState(["change", "begin", "--id", "packed-edit", "--scope", "approved.txt", "--root", projectTarget, "--json"]).status, "baseline_created");
  writeFileSync(path.join(projectTarget, "outside.txt"), "fixture drift\n");
  const drift = runState(["change", "check", "--id", "packed-edit", "--root", projectTarget, "--json"]);
  assert.equal(drift.status, "violation");
  assert.ok(drift.findings.some(item => item.code === "outside_declared_scope" && item.path === "outside.txt"));
  const receipt = runState(["receipt", "export", "--id", "packed-edit", "--root", projectTarget, "--json"]);
  assert.equal(receipt.kind, "verification_receipt");
  assert.equal(receipt.observed_changes.status, "violation");
  assert.ok(receipt.observed_changes.changes.some(item => item.path === "outside.txt" && item.levels.includes("violation")));
  assert.equal(receipt.verification_evidence.status, "not_recorded");

  const recommendedTarget = path.join(tempRoot, "recommended");
  const recommended = runPackedCli(["install", "--target-dir", recommendedTarget]);
  assert.equal(recommended.status, 0, recommended.stderr || recommended.stdout);
  assert.equal(installedCount(recommendedTarget), expectedRecommendedCount);
  assert.match(recommended.stdout, new RegExp(`Installed: ${expectedRecommendedCount} Skills`));
  assert.match(recommended.stdout, /Preset: Recommended/);
  assert.match(recommended.stdout, /\$debug-and-fix/);

  const fullTarget = path.join(tempRoot, "full");
  const full = runPackedCli(["install", "--preset", "full", "--target-dir", fullTarget]);
  assert.equal(full.status, 0, full.stderr || full.stdout);
  assert.equal(installedCount(fullTarget), expectedFullCount);
  assert.match(full.stdout, new RegExp(`Installed: ${expectedFullCount} Skills`));
  assert.match(full.stdout, /Preset: Full/);
  const installedState = runState(["installations", "check", "--target-dir", fullTarget, "--json"]);
  assert.equal(installedState.targets[0].ledger_status, "valid");
  assert.equal(installedState.targets[0].records.length, expectedFullCount);

  const claudeHome = path.join(tempRoot, "claude-config");
  const claudeTarget = path.join(claudeHome, "skills");
  const claude = runPackedCli(["install", "--agent", "claude", "--preset", "full"], {
    CLAUDE_CONFIG_DIR: claudeHome,
  });
  assert.equal(claude.status, 0, claude.stderr);
  assert.equal(installedCount(claudeTarget), expectedFullCount);
  const inventory = JSON.parse(readFileSync(path.join(extracted, "package-assets/project-runtime/inventory.json"), "utf8"));
  for (const [slug, metadata] of inventory) {
    const document = readFileSync(path.join(claudeTarget, slug, "SKILL.md"), "utf8");
    const generic = readFileSync(path.join(fullTarget, slug, "SKILL.md"), "utf8");
    assert.equal(document.split("\n---\n")[0].includes("\ndisable-model-invocation: true"),
      !metadata.execution.allow_implicit_invocation, slug);
    assert.equal(document.replace("\ndisable-model-invocation: true", ""), generic, slug);
  }
  const checkedClaude = runState(["installations", "check", "--target-dir", claudeTarget]);
  assert.equal(checkedClaude.targets[0].records.length, expectedFullCount);
  for (const record of checkedClaude.targets[0].records) {
    assert.equal(record.content_state, "current", record.slug);
    assert.equal(record.source_content_state, "same", record.slug);
  }

  const collision = runPackedCli(["install", "--target-dir", recommendedTarget]);
  assert.equal(collision.status, 0, collision.stderr);
  assert.match(collision.stdout, new RegExp(`unchanged: ${expectedRecommendedCount}`));
  const modifiedSkill = path.join(recommendedTarget, "safe-code-review", "SKILL.md");
  const originalSkill = readFileSync(modifiedSkill, "utf8");
  const staleResource = path.join(recommendedTarget, "safe-code-review", "old-resource.md");
  writeFileSync(modifiedSkill, "local edit\n");
  writeFileSync(staleResource, "obsolete resource\n");
  const replacement = runPackedCli(["install", "--target-dir", recommendedTarget]);
  assert.notEqual(replacement.status, 0);
  assert.equal(readFileSync(modifiedSkill, "utf8"), "local edit\n");
  assert.ok(existsSync(staleResource));
  const forced = runPackedCli(["install", "--target-dir", recommendedTarget, "--force"]);
  assert.equal(forced.status, 0, forced.stderr || forced.stdout);
  assert.equal(readFileSync(modifiedSkill, "utf8"), originalSkill);
  assert.ok(!existsSync(staleResource));
  assert.equal(installedCount(recommendedTarget), expectedRecommendedCount);
  assert.match(forced.stdout, /Installed: 1 Skills; unchanged: 6/);

  const codexHome = path.join(tempRoot, "codex-home");
  const codex = runPackedCli(["install", "--agent", "codex"], {
    CODEX_HOME: codexHome,
    AGENTS_HOME: path.join(tempRoot, "ignored-shared-home"),
  });
  assert.equal(codex.status, 0, codex.stderr || codex.stdout);
  assert.equal(installedCount(path.join(codexHome, "skills")), 7);

  const agentsHome = path.join(tempRoot, "agents-home");
  const shared = runPackedCli(["install", "--agent", "shared"], { AGENTS_HOME: agentsHome });
  assert.equal(shared.status, 0, shared.stderr || shared.stdout);
  assert.equal(installedCount(path.join(agentsHome, "skills")), 7);

  const defaultHome = path.join(tempRoot, "default-home");
  const defaultInstall = runPackedCli(["install"], {
    HOME: defaultHome,
    ...(process.platform === "win32" ? { USERPROFILE: defaultHome } : {}),
  });
  assert.equal(defaultInstall.status, 0, defaultInstall.stderr || defaultInstall.stdout);
  assert.equal(installedCount(path.join(defaultHome, ".agents", "skills")), 7);

  const ambiguousCodex = path.join(tempRoot, "ambiguous-codex");
  const ambiguousAgents = path.join(tempRoot, "ambiguous-agents");
  const ambiguous = runPackedCli(["install"], { CODEX_HOME: ambiguousCodex, AGENTS_HOME: ambiguousAgents });
  assert.equal(ambiguous.status, 2);
  assert.match(ambiguous.stderr, /Multiple Agent homes were detected/);
  assert.ok(!existsSync(ambiguousCodex));
  assert.ok(!existsSync(ambiguousAgents));
} catch (error) {
  testFailed = true;
  throw error;
} finally {
  try {
    rmSync(tempRoot, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
  } catch (cleanupError) {
    if (!testFailed) throw cleanupError;
    console.error("Additional error cleaning up npm tarball test:", cleanupError);
  }
}

assert.ok(!existsSync(tempRoot), "npm tarball test temp directory was not cleaned");
console.log(`npm tarball tests passed: minimal contents, isolated CLI, Recommended ${expectedRecommendedCount}/${expectedRecommendedCount}, Full ${expectedFullCount}/${expectedFullCount}, options, safety, and cleanup.`);
