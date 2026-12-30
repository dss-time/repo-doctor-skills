import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { walkFiles } from "../../tools/deterministic-files.mjs";
import { parseYamlSubset } from "../../tools/validate-yaml-schemas.mjs";
import { recommendedSkills } from "../../src/install.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = relative => readFileSync(path.join(root, relative), "utf8");
const baseline = JSON.parse(read("tests/skill-quality/single-agent-compatibility.json"));

// Check separately pinned convention sections and explicitly reviewed upgrades.
// The historical inventory and hashes stay available for comparison.
function baselineBytes(filename) {
  const bytes = readFileSync(path.join(root, filename));
  if (filename.endsWith("/skill.yaml")) {
    const content = bytes.toString("utf8");
    assert.match(content, /^default_locale: en$/m, `${filename}: English must be the default`);
    // Compare established Skill behavior against the original locale metadata.
    return Buffer.from(content.replace(/^default_locale: en$/m, "default_locale: zh-CN"));
  }
  const addition = baseline.reference_additions?.[path.basename(filename)];
  if (!addition || !filename.includes('/references/')) return bytes;
  const content = bytes.toString('utf8');
  const start = content.indexOf(addition.heading + '\n');
  assert.ok(start >= 0, `${filename}: missing pinned convention section`);
  const end = content.indexOf('\n## ', start + addition.heading.length);
  assert.ok(end > start, `${filename}: missing following section`);
  const section = content.slice(start, end + 1);
  assert.equal(createHash('sha256').update(section).digest('hex'), addition.sha256,
    `${filename}: convention addition changed; review it explicitly`);
  return Buffer.from(content.slice(0, start) + content.slice(end + 1));
}

const reviewedTrees = {
  ...baseline.change_safety_upgrade?.trees,
  ...baseline.change_guard_integration?.trees,
  ...baseline.english_distribution?.trees,
  ...baseline.guarded_workflow?.trees,
  ...baseline.english_canonical?.trees,
  ...baseline.chinese_experience?.trees,
  ...baseline.ux_and_metadata_unification?.trees,
  ...baseline.project_conventions?.trees,
  ...baseline.core_ux_and_scars?.trees,
  ...baseline.offline_guard?.trees,
  ...baseline.guard_release_versions.trees,
  ...baseline.coordination_retries.trees,
  ...baseline.offline_verification.trees,
};
assert.ok(Object.keys(reviewedTrees).every(group => Object.hasOwn(baseline.trees, group)), "Upgrade pins must refer to historical groups");
for (const [group, expected] of Object.entries(baseline.trees)) {
  const current = reviewedTrees[group] ?? expected;
  const absolute = path.join(root, group);
  const entries = statSync(absolute).isFile() ? [absolute] : walkFiles(absolute);
  const files = entries.map(file => path.relative(root, file).split(path.sep).join("/")).sort();
  const hash = createHash("sha256");
  for (const filename of files) {
    const digest = createHash("sha256").update(baselineBytes(filename)).digest("hex");
    hash.update(JSON.stringify([filename, digest]) + "\n");
  }
  assert.equal(files.length, current.file_count, `${group}: existing file inventory changed`);
  assert.equal(hash.digest("hex"), current.sha256, `${group}: single-agent compatibility baseline changed`);
}

assert.deepEqual(recommendedSkills, [
  "debug-and-fix", "scan-and-fix", "review-and-harden", "bug-root-cause-analysis",
  "change-impact-analysis", "safe-fix-implementation", "safe-code-review",
]);

const skill = "packs/engineering/repo-doctor/skills/multi-agent-workflow";
const metadata = parseYamlSubset(read(`${skill}/skill.yaml`));
assert.equal(metadata.execution.allow_implicit_invocation, true);
assert.equal(metadata.permissions.access_network, false);
assert.equal(metadata.permissions.destructive_actions_allowed, false);

const cases = JSON.parse(read("tests/skill-quality/activation-cases.json"))
  .filter(item => item.subject_skill === "multi-agent-workflow");
for (const locale of ["en", "zh-CN"]) {
  assert.ok(cases.some(item => item.locale === locale && item.kind === "positive"
    && item.expected_skill === "multi-agent-workflow"));
  assert.ok(cases.some(item => item.locale === locale && ["adjacent", "negative"].includes(item.kind)
    && item.must_not_trigger.includes("multi-agent-workflow")));
}

for (const folder of ["skills", "plugins/repo-doctor/skills"]) {
  const rendered = read(`${folder}/multi-agent-workflow/SKILL.md`);
  assert.ok(rendered.includes("selected_mode"));
  assert.ok(rendered.includes("single") && rendered.includes("multi"));
  assert.ok(read(`${folder}/multi-agent-workflow/references/worker-protocol.en.md`).includes("task_id"));
}

console.log(`Multi-agent integration contracts passed: ${Object.keys(baseline.trees).length} baseline groups checked, ${Object.keys(reviewedTrees).length} explicit upgrade pins, 7 focused default Skills, distribution and bilingual activation boundaries.`);
