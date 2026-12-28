import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";

const content = readFileSync(path.join(process.cwd(), ".github", "workflows", "ci.yml"), "utf8");
const workflow = parse(content);
assert.match(readFileSync(".gitattributes", "utf8"), /^\* text=auto eol=lf$/m);
const compatibility = workflow.jobs.compatibility;
assert.deepEqual(compatibility.strategy.matrix.os, ["ubuntu-latest", "macos-latest", "windows-latest"]);
assert.deepEqual(compatibility.strategy.matrix.node, ["18", "lts/*"]);
assert.equal(JSON.parse(readFileSync("package.json", "utf8")).engines.node, ">=18");
assert.ok(compatibility.steps.some((step) => step.run === "node tests/unit/test-installer.mjs"));
assert.ok(compatibility.steps.some((step) => step.run === "npm run test:npm"
  && step.if === "matrix.node == '18' || runner.os != 'Linux'"));
const qualityContent = content.slice(content.indexOf("  quality-gates:"));
const required = [
  /actions\/checkout@[0-9a-f]{40}\s+#\s*v6/,
  /find bin src tools evals\/runners tests\/unit -type f -name .*?-print0 \| xargs -0 -n 1 node --check/,
  /npm run typecheck/,
  /actions\/setup-node@[0-9a-f]{40}\s+#\s*v6/,
  /node-version:\s*["']?lts\/\*/,
  /npm run validate/,
  /npm run test:core/,
  /npm run test:ux/,
  /npm run test:npm/,
  /npm run build/,
  /npm run docs:check/,
  /npm run quality:check/,
  /node bin\/repo-doctor-skills\.mjs skills lint skills --strict && node bin\/repo-doctor-skills\.mjs skills lint plugins --strict/,
  /npm run release:check/,
  /git diff --exit-code/
];
for (const pattern of required) assert.match(content, pattern, `CI missing ${pattern}`);
const order = [
  "npm run validate",
  "npm run test:core",
  "npm run test:ux",
  "npm run test:npm",
  "npm run build",
  "npm run docs:check",
  "npm run quality:check",
  "npm run release:check",
];
let previous = -1;
for (const command of order) {
  const index = qualityContent.indexOf(command);
  assert.ok(index > previous, `CI command out of order: ${command}`);
  previous = index;
}
assert.match(content, /permissions:\s*\n\s+contents:\s+read/);
assert.match(content, /persist-credentials:\s+false/);
assert.match(content, /run: npm run release:check -- --development/);
assert.match(content, /if: startsWith\(github\.ref, 'refs\/tags\/v'\)\s+run: npm run release:check\s*\n/);
assert.doesNotMatch(content, /npm publish|gh release|git push/);

const actionYaml = readFileSync(path.join(process.cwd(), "action.yml"), "utf8");
const action = parse(actionYaml);
assert.equal(action.runs?.using, "composite");
assert.ok(action.inputs?.mode && action.inputs?.paths && action.inputs?.strict);
for (const step of action.runs.steps) {
  if (typeof step.run === "string") {
    assert.doesNotMatch(step.run, /\$\{\{\s*inputs\./, "action.yml must pass inputs through env, not inline shell interpolation");
  }
}
const actionSmoke = spawnSync(process.execPath, ["tools/github-action.mjs"], {
  cwd: process.cwd(),
  encoding: "utf8",
  env: { ...process.env, INPUT_MODE: "skills-lint", INPUT_PATHS: "skills", INPUT_STRICT: "true", INPUT_JSON: "true" },
});
assert.equal(actionSmoke.status, 0, actionSmoke.stderr || actionSmoke.stdout);
assert.equal(JSON.parse(actionSmoke.stdout).summary.warnings, 0);

const actionAuditSmoke = spawnSync(process.execPath, ["tools/github-action.mjs"], {
  cwd: process.cwd(),
  encoding: "utf8",
  env: { ...process.env, INPUT_MODE: "skills-audit", INPUT_PATHS: "skills", INPUT_STRICT: "true", INPUT_JSON: "true" },
});
assert.equal(actionAuditSmoke.status, 0, actionAuditSmoke.stderr || actionAuditSmoke.stdout);
assert.equal(JSON.parse(actionAuditSmoke.stdout).summary.errors, 0);

console.log("CI contract test passed for complete ordered, read-only quality gates and GitHub Action.");
