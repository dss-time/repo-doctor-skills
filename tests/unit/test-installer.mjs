import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { parse } from "yaml";
import { discoverCanonicalSkillDirs } from "../../tools/build-skills.mjs";
import { install, recommendedSkills, runInstallerCli } from "../../src/install.mjs";
import { readInstallationState, recordInstallation } from "../../src/installation-state.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const releaseContract = JSON.parse(readFileSync(path.join(root, "tools", "release-contract.json"), "utf8"));
const expectedFullCount = releaseContract.packs.reduce((sum, pack) => sum + pack.activeSkillCount, 0);
const expectedRecommendedCount = recommendedSkills.length;
const expectedExpansionCount = expectedFullCount - expectedRecommendedCount;
const tempRoot = mkdtempSync(path.join(tmpdir(), "repo-doctor-installer-"));

try {
  const target = path.join(tempRoot, "recommended-skills");
  const result = spawnSync(process.execPath, [
    path.join(root, "src", "install.mjs"),
    "--target-dir",
    target,
  ], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      HOME: path.join(tempRoot, "isolated-home"),
      CODEX_HOME: "",
      AGENTS_HOME: "",
    },
    timeout: 15000,
  });

  assert.equal(result.status, 0, result.stderr || result.stdout);
  const installed = readdirSync(target, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(installed, [...recommendedSkills].sort());
  for (const slug of installed) assert.ok(existsSync(path.join(target, slug, "SKILL.md")), `${slug}: SKILL.md missing`);
  assert.match(result.stdout, /Repo Doctor Skills installed\./);
  assert.match(result.stdout, new RegExp(`Installed: ${expectedRecommendedCount} Skills`));
  assert.match(result.stdout, /Preset: Recommended/);
  assert.match(result.stdout, /\$debug-and-fix/);
  assert.match(result.stdout, /unchanged: 0/);

  const fullTarget = path.join(tempRoot, "full-skills");
  const full = spawnSync(process.execPath, [
    path.join(root, "src", "install.mjs"),
    "--preset",
    "full",
    "--target-dir",
    fullTarget,
  ], { cwd: root, encoding: "utf8", env: { ...process.env, HOME: path.join(tempRoot, "isolated-home") }, timeout: 15000 });
  assert.equal(full.status, 0, full.stderr || full.stdout);
  assert.equal(readdirSync(fullTarget, { withFileTypes: true }).filter((entry) => entry.isDirectory()).length, expectedFullCount);
  assert.match(full.stdout, new RegExp(`Installed: ${expectedFullCount} Skills`));
  assert.match(full.stdout, /Preset: Full/);

  const cli = (args) => spawnSync(process.execPath, [path.join(root, "src/install.mjs"), ...args], {
    cwd: root, encoding: "utf8", env: { ...process.env, CODEX_HOME: "", AGENTS_HOME: "" }, timeout: 15000,
  });
  const repeated = cli(["--target-dir", target]);
  assert.equal(repeated.status, 0, repeated.stderr);
  assert.match(repeated.stdout, new RegExp(`Installed: 0 Skills; unchanged: ${expectedRecommendedCount}`));
  const expansion = cli(["--preset", "full", "--target-dir", target]);
  assert.equal(expansion.status, 0, expansion.stderr);
  assert.match(expansion.stdout, new RegExp(`Installed: ${expectedExpansionCount} Skills; unchanged: ${expectedRecommendedCount}`));
  assert.equal(readdirSync(target).length, expectedFullCount);

  const featureTarget = path.join(tempRoot, "feature-only");
  const featureInstall = cli(["--skill", "feature-implementation", "--language", "en", "--target-dir", featureTarget]);
  assert.equal(featureInstall.status, 0, featureInstall.stderr);
  assert.deepEqual(readdirSync(featureTarget), ["feature-implementation"]);
  const featureBody = readFileSync(path.join(featureTarget, "feature-implementation", "SKILL.md"), "utf8");
  assert.ok(featureBody.includes("# Feature Implementation"));
  assert.ok(!featureBody.includes("# 功能实施"));
  assert.ok(!featureBody.includes("report test authoring blocked"));
  assert.match(featureBody, /references\/testing-contract.en.md/);
  assert.deepEqual(
    readFileSync(path.join(featureTarget, "feature-implementation/references/testing-contract.en.md")),
    readFileSync(path.join(root, "packs/engineering/repo-doctor/references/testing-contract.en.md")),
    "individual feature installation must include its canonical test discipline",
  );
  assert.ok(!existsSync(path.join(featureTarget, "safe-test-implementation")), "feature installation needs no second Skill");

  const routerTarget = path.join(tempRoot, "router-only");
  const routerInstall = cli(["--skill", "repo-doctor-router", "--target-dir", routerTarget]);
  assert.equal(routerInstall.status, 0, routerInstall.stderr);
  assert.deepEqual(readdirSync(routerTarget), ["repo-doctor-router"]);
  assert.deepEqual(
    readFileSync(path.join(routerTarget, "repo-doctor-router/references/workflows.yaml")),
    readFileSync(path.join(root, "packs/engineering/repo-doctor/workflows.yaml")),
    "standalone Router must carry the canonical registry without needing the source repository",
  );
  assert.match(readFileSync(path.join(routerTarget, "repo-doctor-router/SKILL.md"), "utf8"), /references\/workflows.yaml/);
  assert.ok(!existsSync(path.join(routerTarget, "repo-doctor-router/references/testing-contract.en.md")));
  assert.ok(!existsSync(path.join(fullTarget, "safe-code-review/references/testing-contract.en.md")));
  assert.ok(!existsSync(path.join(fullTarget, "safe-code-review/references/workflows.yaml")));
  assert.ok(!existsSync(path.join(fullTarget, "safe-code-review/references/workflow-coordination.mjs")));

  for (const language of ["en"]) {
    const individual = path.join(tempRoot, `individual-${language}`);
    const selected = cli(["--skill", "safe-code-review", "--language", language, "--target-dir", individual]);
    assert.equal(selected.status, 0, selected.stderr);
    assert.deepEqual(readdirSync(individual), ["safe-code-review"]);
    const body = readFileSync(path.join(individual, "safe-code-review/SKILL.md"), "utf8");
    assert.ok(!body.includes("# 简体中文\n"), "English-only SKILL.md must not include Chinese section");
    assert.ok(existsSync(path.join(individual, "safe-code-review/agents/openai.yaml")));
    assert.ok(!existsSync(path.join(individual, "safe-code-review/references/execution-modes.zh-CN.md")));
    assert.match(selected.stdout, /Try: \$safe-code-review/);
  }

  const unsupported = path.join(tempRoot, "unsupported-bilingual");
  const rejected = cli(["--skill", "safe-code-review", "--language", "bilingual", "--target-dir", unsupported]);
  assert.equal(rejected.status, 2, rejected.stderr);
  assert.match(rejected.stderr, /Choose en or zh-CN/);
  assert.ok(!existsSync(unsupported));

  const localizedTarget = path.join(tempRoot, "chinese-installation");
  const chinese = cli(["--skill", "repo-doctor-router", "--language", "zh-CN", "--target-dir", localizedTarget]);
  assert.equal(chinese.status, 0, chinese.stderr);
  assert.match(chinese.stdout, /已安装英文单源规则.*中文触发与中文回复.*离线.*无需翻译 API Key/);
  const localizedDocument = readFileSync(path.join(localizedTarget, "repo-doctor-router/SKILL.md"), "utf8");
  assert.doesNotMatch(localizedDocument, /^# 简体中文$/m);
  assert.match(localizedDocument, /中文触发：/);
  assert.match(localizedDocument, /Always reply, ask clarifying questions/);
  assert.equal(readInstallationState(localizedTarget).entries["repo-doctor-router"].language, "zh-CN");

  const priorFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error("Installer attempted network access"); };
  try {
    const offlineTarget = path.join(tempRoot, "offline-proof");
    await install({ skill: "safe-code-review", language: "zh-CN", target: offlineTarget });
    const first = readFileSync(path.join(offlineTarget, "safe-code-review/SKILL.md"), "utf8");
    await install({ skill: "safe-code-review", language: "en", target: offlineTarget });
    assert.equal(readFileSync(path.join(offlineTarget, "safe-code-review/SKILL.md"), "utf8"), first);
  } finally { globalThis.fetch = priorFetch; }

  const changedFile = path.join(target, "safe-code-review/SKILL.md");
  const originalContent = readFileSync(changedFile, "utf8");
  const staleResource = path.join(target, "safe-code-review/old-resource.md");
  writeFileSync(changedFile, "user-owned edit\n");
  writeFileSync(staleResource, "obsolete resource\n");
  const unselectedFile = path.join(target, "feature-implementation/SKILL.md");
  writeFileSync(unselectedFile, "unselected local edit\n");
  const replace = cli(["--skill", "safe-code-review", "--target-dir", target]);
  assert.notEqual(replace.status, 0);
  assert.match(replace.stderr, /modified/);
  assert.equal(readFileSync(changedFile, "utf8"), "user-owned edit\n");
  assert.ok(existsSync(staleResource));
  const forced = cli(["--skill", "safe-code-review", "--target-dir", target, "--force"]);
  assert.equal(forced.status, 0, forced.stderr);
  const backup = forced.stdout.match(/Backup: (.+)/)[1];
  assert.equal(readFileSync(path.join(backup, "safe-code-review/SKILL.md"), "utf8"), "user-owned edit\n");
  assert.ok(existsSync(path.join(backup, "safe-code-review/old-resource.md")));
  assert.equal(readFileSync(changedFile, "utf8"), originalContent);
  assert.ok(!existsSync(staleResource));
  assert.equal(readFileSync(unselectedFile, "utf8"), "unselected local edit\n");
  assert.equal(readdirSync(target).length, expectedFullCount);

  const linked = path.join(target, "safe-code-review/user-link");
  symlinkSync(changedFile, linked);
  assert.notEqual(cli(["--skill", "safe-code-review", "--target-dir", target, "--force"]).status, 0);
  assert.ok(fs.lstatSync(linked).isSymbolicLink());

  for (const args of [["--skill", "../escape"], ["--skill", "missing"], ["--language", "xx"], ["--force", "--force"], ["--skill"], ["--unknown"], ["--preset", "full", "--skill", "safe-code-review"]]) {
    const absent = path.join(tempRoot, "must-stay-absent");
    const invalid = cli(["--target-dir", absent, ...args]);
    assert.notEqual(invalid.status, 0, JSON.stringify(args));
    assert.ok(!existsSync(absent), "invalid request wrote its destination");
  }

  const codexHome = path.join(tempRoot, "codex-home");
  const explicitCodex = spawnSync(process.execPath, [
    path.join(root, "src", "install.mjs"),
    "--agent",
    "codex",
  ], { cwd: root, encoding: "utf8", env: { ...process.env, HOME: path.join(tempRoot, "isolated-home"), CODEX_HOME: codexHome, AGENTS_HOME: "" }, timeout: 15000 });
  assert.equal(explicitCodex.status, 0, explicitCodex.stderr || explicitCodex.stdout);
  assert.equal(readdirSync(path.join(codexHome, "skills"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).length, 7);

  const claudeHome = path.join(tempRoot, "claude-home");
  const explicitClaude = spawnSync(process.execPath, [
    path.join(root, "src", "install.mjs"),
    "--agent",
    "claude",
  ], { cwd: root, encoding: "utf8", env: { ...process.env, HOME: path.join(tempRoot, "isolated-home"), CLAUDE_CONFIG_DIR: claudeHome, CODEX_HOME: "", AGENTS_HOME: "" }, timeout: 15000 });
  assert.equal(explicitClaude.status, 0, explicitClaude.stderr || explicitClaude.stdout);
  assert.equal(readdirSync(path.join(claudeHome, "skills"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).length, 7);
  const claudeTarget = path.join(claudeHome, "skills");
  const claudeArgs = ["--agent", "claude", "--preset", "full", "--target-dir", claudeTarget];
  const expandedClaude = cli(claudeArgs);
  assert.equal(expandedClaude.status, 0, expandedClaude.stderr);
  for (const directory of discoverCanonicalSkillDirs(path.join(root, "packs"))) {
    const slug = path.basename(directory);
    const { execution } = parse(readFileSync(path.join(directory, "skill.yaml"), "utf8"));
    const header = dir => parse(readFileSync(path.join(dir, slug, "SKILL.md"), "utf8").split("\n---\n")[0]);
    assert.equal(header(claudeTarget)["disable-model-invocation"],
      execution.allow_implicit_invocation ? undefined : true, slug);
    assert.equal(header(fullTarget)["disable-model-invocation"], undefined, slug);
  }
  const repeatClaude = cli(claudeArgs);
  assert.equal(repeatClaude.status, 0, repeatClaude.stderr);
  assert.match(repeatClaude.stdout, /Installed: 0 Skills/);
  const removedClaude = spawnSync(process.execPath, [
    path.join(root, "bin", "repo-doctor-skills.mjs"),
    "uninstall",
    "--all",
    "--agent",
    "claude",
  ], { cwd: root, encoding: "utf8", env: { ...process.env, HOME: path.join(tempRoot, "isolated-home"), CLAUDE_CONFIG_DIR: claudeHome, CODEX_HOME: "", AGENTS_HOME: "" }, timeout: 15000 });
  assert.equal(removedClaude.status, 0, removedClaude.stderr || removedClaude.stdout);
  assert.deepEqual(readdirSync(path.join(claudeHome, "skills")), []);

  // Upgrade an unmodified pre-fix installation, then protect local edits.
  const upgrade = path.join(tempRoot, "upgrade");
  const one = ["--skill", "security-focused-review", "--target-dir", upgrade];
  assert.equal(cli(one).status, 0);
  const upgraded = cli([...one, "--agent", "claude"]);
  assert.equal(upgraded.status, 0, upgraded.stderr);
  assert.match(upgraded.stdout, /Installed: 1 Skills/);
  const marker = path.join(upgrade, "security-focused-review", "SKILL.md");
  const customized = readFileSync(marker, "utf8").replace("disable-model-invocation: true\n", "");
  writeFileSync(marker, customized);
  assert.notEqual(cli([...one, "--agent", "claude"]).status, 0);
  assert.equal(readFileSync(marker, "utf8"), customized);

  const projectClaude = path.join(tempRoot, "project", ".claude", "skills");
  const router = "repo-doctor-router";
  await install({ target: projectClaude, skill: router });
  assert.match(readFileSync(path.join(projectClaude, router, "SKILL.md"), "utf8"), /^disable-model-invocation: true$/m);
  const codexOnly = path.join(tempRoot, "codex-only");
  await install({ target: codexOnly, skill: router, agent: "codex" });
  assert.doesNotMatch(readFileSync(path.join(codexOnly, router, "SKILL.md"), "utf8"), /disable-model-invocation/);

  const ambiguous = spawnSync(process.execPath, [path.join(root, "src", "install.mjs")], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      HOME: path.join(tempRoot, "isolated-home"),
      CODEX_HOME: path.join(tempRoot, "ambiguous-codex"),
      AGENTS_HOME: path.join(tempRoot, "ambiguous-agents"),
    },
    timeout: 15000,
  });
  assert.equal(ambiguous.status, 2);
  assert.match(ambiguous.stderr, /Multiple Agent homes were detected/);
  assert.ok(!existsSync(path.join(tempRoot, "ambiguous-codex")));
  assert.ok(!existsSync(path.join(tempRoot, "ambiguous-agents")));

  // Exercise a partial batch: replace one customized Skill, add one new Skill,
  // then fail the next replacement. Everything must return to its prior state.
  for (const failRestore of [false, true]) {
    const rollbackTarget = path.join(tempRoot, `rollback-${failRestore}`);
    const [first, added, failing] = recommendedSkills;
    for (const skill of [first, failing]) {
      await install({ skill, target: rollbackTarget });
      writeFileSync(path.join(rollbackTarget, skill, "custom.txt"), `original ${skill}`);
    }
    const originalRename = fs.renameSync;
    let backup;
    fs.renameSync = (from, to) => {
      if (to === path.join(rollbackTarget, failing) && !from.includes(".repo-doctor-backup-")) {
        throw Object.assign(new Error("injected install EIO"), { code: "EIO" });
      }
      if (failRestore && from.includes(".repo-doctor-backup-") && to === path.join(rollbackTarget, failing)) {
        backup = from;
        throw Object.assign(new Error("injected restore EIO"), { code: "EIO" });
      }
      return originalRename(from, to);
    };
    syncBuiltinESMExports();
    try {
      await assert.rejects(install({ target: rollbackTarget, force: true }), failRestore ? /Recovery files preserved at/ : /previous Skills restored/);
    } finally {
      fs.renameSync = originalRename;
      syncBuiltinESMExports();
    }
    assert.equal(readFileSync(path.join(rollbackTarget, first, "custom.txt"), "utf8"), `original ${first}`);
    assert.ok(!existsSync(path.join(rollbackTarget, added)), "newly installed Skill must also roll back");
    const restored = failRestore ? backup : path.join(rollbackTarget, failing);
    assert.equal(readFileSync(path.join(restored, "custom.txt"), "utf8"), `original ${failing}`);
    const stagingDirs = readdirSync(tempRoot).filter((name) => name.startsWith(".repo-doctor-install-"));
    assert.equal(stagingDirs.length, failRestore ? 1 : 0, "retain backup only when restoration needs recovery");
  }

  // Verify --prune removes retired/renamed Repo Doctor Skills while preserving third-party Skills and symlinks.
  const pruneTarget = path.join(tempRoot, "prune-skills");
  assert.equal(cli(["--skill", "debug-and-fix", "--target-dir", pruneTarget]).status, 0);
  const mkSkill = (dir, slug, body = "---\nname: " + slug + "\ndescription: fixture\n---\n") => {
    fs.mkdirSync(path.join(dir, slug), { recursive: true });
    writeFileSync(path.join(dir, slug, "SKILL.md"), body);
  };
  mkSkill(pruneTarget, "pdf-review-basic");
  mkSkill(pruneTarget, "word-document-review-basic");
  mkSkill(pruneTarget, "requirements-to-spec");
  mkSkill(pruneTarget, "custom-third-party");
  const symlinkSource = path.join(tempRoot, "symlinked-legacy");
  mkSkill(tempRoot, "symlinked-legacy");
  symlinkSync(symlinkSource, path.join(pruneTarget, "excel-data-quality-check-basic"));

  recordInstallation(pruneTarget, { slugs: ["pdf-review-basic", "requirements-to-spec"], version: "0.1.0",
    language: "en", expectedRevision: readInstallationState(pruneTarget).revision });
  writeFileSync(path.join(pruneTarget, "requirements-to-spec/notes.md"), "custom");
  const pruned = cli(["--skill", "debug-and-fix", "--prune", "--target-dir", pruneTarget]);
  assert.equal(pruned.status, 0, pruned.stderr || pruned.stdout);
  assert.match(pruned.stdout, /Pruned: 1 legacy Skills/);
  assert.ok(!existsSync(path.join(pruneTarget, "pdf-review-basic")));
  assert.ok(existsSync(path.join(pruneTarget, "word-document-review-basic")));
  assert.ok(existsSync(path.join(pruneTarget, "requirements-to-spec")));
  assert.ok(existsSync(path.join(pruneTarget, "debug-and-fix", "SKILL.md")));
  assert.ok(existsSync(path.join(pruneTarget, "custom-third-party", "SKILL.md")), "third-party Skill must be preserved");
  assert.ok(fs.lstatSync(path.join(pruneTarget, "excel-data-quality-check-basic")).isSymbolicLink(), "symlinks must not be removed");

  // Verify uninstall (--skill and --all) removes only Repo Doctor Skills, updates ledger, and protects third-party Skills.
  const binPath = path.join(root, "bin", "repo-doctor-skills.mjs");
  const runBin = (args) => spawnSync(process.execPath, [binPath, ...args], {
    cwd: root, encoding: "utf8", env: { ...process.env, CODEX_HOME: "", AGENTS_HOME: "" }, timeout: 15000,
  });
  const uninstallTarget = path.join(tempRoot, "uninstall-skills");
  assert.equal(runBin(["install", "--target-dir", uninstallTarget]).status, 0);
  mkSkill(uninstallTarget, "pdf-review-basic");
  mkSkill(uninstallTarget, "third-party-skill");

  assert.equal(runBin(["uninstall", "--target-dir", uninstallTarget]).status, 2);
  assert.equal(runBin(["uninstall", "--skill", "third-party-skill", "--target-dir", uninstallTarget]).status, 2);
  assert.ok(existsSync(path.join(uninstallTarget, "third-party-skill", "SKILL.md")));

  const removedOne = runBin(["uninstall", "--skill", "safe-code-review", "--target-dir", uninstallTarget]);
  assert.equal(removedOne.status, 0, removedOne.stderr || removedOne.stdout);
  assert.match(removedOne.stdout, /Removed: 1 Skills \(safe-code-review\)/);
  assert.ok(!existsSync(path.join(uninstallTarget, "safe-code-review")));
  assert.equal(Object.hasOwn(readInstallationState(uninstallTarget).entries, "safe-code-review"), false);
  assert.equal(Object.hasOwn(readInstallationState(uninstallTarget).entries, "debug-and-fix"), true);

  mkSkill(uninstallTarget, "report-writer", "my own skill");
  writeFileSync(path.join(uninstallTarget, "debug-and-fix/notes.md"), "custom");
  for (const extra of [[], ["--force"]]) {
    const conflict = runBin(["install", "--preset", "full", "--target-dir", uninstallTarget, ...extra]);
    assert.notEqual(conflict.status, 0);
    assert.equal(readFileSync(path.join(uninstallTarget, "report-writer/SKILL.md"), "utf8"), "my own skill");
    assert.ok(!existsSync(path.join(uninstallTarget, "safe-code-review")));
  }
  assert.match(runBin(["uninstall", "--skill", "report-writer", "--target-dir", uninstallTarget]).stdout, /Skipped/);
  const removedAll = runBin(["uninstall", "--all", "--target-dir", uninstallTarget]);
  assert.equal(removedAll.status, 0, removedAll.stderr || removedAll.stdout);
  assert.match(removedAll.stdout, new RegExp(`Removed: ${expectedRecommendedCount - 2} Skills`));
  assert.deepEqual(readdirSync(uninstallTarget).sort(), ["debug-and-fix", "pdf-review-basic", "report-writer", "third-party-skill"]);
  assert.deepEqual(Object.keys(readInstallationState(uninstallTarget).entries), ["debug-and-fix"]);

  const absentUninstall = path.join(tempRoot, "never-existed");
  const noopUninstall = runBin(["uninstall", "--all", "--target-dir", absentUninstall]);
  assert.equal(noopUninstall.status, 0, noopUninstall.stderr);
  assert.ok(!existsSync(absentUninstall));
} finally {
  rmSync(tempRoot, { recursive: true, force: true });
}

assert.ok(!existsSync(tempRoot), "installer test temp directory was not cleaned");
console.log(`Installer tests passed: Recommended ${expectedRecommendedCount}/${expectedRecommendedCount}, Full ${expectedFullCount}/${expectedFullCount}, explicit Codex target, ambiguous-target safety, and cleanup.`);
