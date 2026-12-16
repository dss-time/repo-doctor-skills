import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const packageJson = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const binPath = path.join(root, "bin", "repo-doctor-skills.mjs");

assert.equal(packageJson.name, "repo-doctor-skills");
assert.equal(packageJson.version, "0.15.0");
assert.notEqual(packageJson.private, true, "public CLI package must not be private");
assert.deepEqual(packageJson.bin, { "repo-doctor-skills": "bin/repo-doctor-skills.mjs" });
assert.equal(packageJson.publishConfig?.access, "public");
assert.equal(packageJson.publishConfig?.registry, "https://registry.npmjs.org/");
assert.ok(Array.isArray(packageJson.files) && packageJson.files.includes("bin/"));
assert.ok(packageJson.files.includes("package-assets/"));
assert.deepEqual(packageJson.files, ["bin/", "src/", "package-assets/", "README.md", "LICENSE"]);
assert.deepEqual(packageJson.dependencies ?? {}, {}, "runtime dependencies must remain empty");
assert.equal(packageJson.main, "./src/index.mjs");
assert.equal(packageJson.types, "./src/index.d.ts");
assert.deepEqual(packageJson.exports, {
  ".": { types: "./src/index.d.ts", import: "./src/index.mjs" },
});

const publicApi = await import("../../src/index.mjs");
for (const symbol of [
  "runChangeGuard",
  "inspectGuardBaseline",
  "inspectGuardScope",
  "validateChangeGuardId",
  "isolateWorkflow",
  "verifyWorkflow",
  "installGuardHooks",
  "updateGuardHooks",
  "uninstallGuardHooks",
  "handleGuardHook",
  "isSafeReadOnlyShellCommand",
  "shellPolicies",
  "buildVerificationReceipt",
  "renderVerificationReceipt",
  "writeVerificationReceipt",
  "lintSkills",
  "install",
  "uninstall",
  "recommendedSkills",
  "inspectInstallations",
  "legacySkillSlugs",
  "mcpTools",
  "handleMcpMessage",
  "startMcpServer",
]) {
  assert.ok(symbol in publicApi, `public JS API missing export ${symbol}`);
}
const lintResult = publicApi.lintSkills(["skills"], root);
assert.equal(lintResult.summary.errors, 0);
assert.equal(lintResult.summary.warnings, 0);

const bin = readFileSync(binPath, "utf8");
assert.ok(bin.startsWith("#!/usr/bin/env node\n"), "CLI bin must have a Node shebang");
if (process.platform !== "win32") {
  assert.ok((statSync(binPath).mode & 0o111) !== 0, "CLI bin must be executable on POSIX systems");
}

console.log(`Public npm package contract test passed for repo-doctor-skills@${packageJson.version}.`);
