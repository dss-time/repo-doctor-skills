import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { parseYamlSubset } from "../../tools/validate-yaml-schemas.mjs";
import { discoverCanonicalSkillDirs, renderCodexSkill, writeInstallableCodexSkill } from "../../tools/build-skills.mjs";
import { compareNames, walkFiles } from "../../tools/deterministic-files.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const compatibilityRoot = path.join(root, "skills");
const fixtureNames = new Set(["wrong-name", "valid-skill"]);

function frontmatter(filename) {
  const content = readFileSync(filename, "utf8");
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  assert.ok(match, `${path.relative(root, filename)}: missing YAML frontmatter`);
  const parsed = parse(match[1]);
  assert.ok(parsed && typeof parsed === "object" && !Array.isArray(parsed), `${path.relative(root, filename)}: frontmatter must be a mapping`);
  assert.equal(typeof parsed.name, "string", `${path.relative(root, filename)}: name must be a string`);
  assert.equal(typeof parsed.description, "string", `${path.relative(root, filename)}: description must be a string`);
  return parsed;
}

const canonicalDirs = discoverCanonicalSkillDirs(path.join(root, "packs"));
// Direct write-capable engineering calls must ship the shared convention rules;
// relying on a separate onboarding Skill would fail for isolated installations.
for (const directory of canonicalDirs.filter(directory => directory.includes(`${path.sep}repo-doctor${path.sep}`))) {
  const metadata = parseYamlSubset(readFileSync(path.join(directory, "skill.yaml"), "utf8"));
  if (!metadata.permissions.write_files) continue;
  for (const [locale, heading] of [["en", "## 5. Adapt to project conventions within the edit scope"]]) {
    const resource = `user-workspace-safety.${locale}.md`;
    assert.ok(readFileSync(path.join(directory, `instructions.${locale}.md`), "utf8").includes(`references/${resource}`),
      `${metadata.id}: direct invocation cannot reach convention guidance`);
    const checklist = readFileSync(path.join(compatibilityRoot, path.basename(directory), "references", resource), "utf8");
    assert.match(checklist, /project conventions --path/);
    assert.match(checklist, /without the CLI/i);
    assert.ok(checklist.includes(heading),
      `${metadata.id}: isolated installation lacks convention guidance`);
  }
}
const expectedSlugs = canonicalDirs.map((directory) => path.basename(directory)).sort(compareNames);
assert.equal(new Set(expectedSlugs).size, expectedSlugs.length, "canonical active Skill slugs must be unique across Packs");

assert.ok(existsSync(compatibilityRoot), "skills/: generated skills.sh compatibility output is missing; run npm run build");
const distributableDirs = readdirSync(compatibilityRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(path.join(compatibilityRoot, entry.name, "SKILL.md")))
  .map((entry) => entry.name)
  .sort(compareNames);
assert.deepEqual(distributableDirs, expectedSlugs, "skills.sh compatibility output must exactly match canonical active Skill slugs");

const names = [];
for (const slug of distributableDirs) {
  assert.ok(!fixtureNames.has(slug), `fixture leaked into compatibility output: ${slug}`);
  const filename = path.join(compatibilityRoot, slug, "SKILL.md");
  const metadata = frontmatter(filename);
  assert.equal(metadata.name, slug, `${slug}: frontmatter name must match directory slug`);
  names.push(metadata.name);
  const canonicalDir = canonicalDirs.find((directory) => path.basename(directory) === slug);
  assert.equal(readFileSync(filename, "utf8"), renderCodexSkill(canonicalDir), `${slug}: generated SKILL.md drift`);
}
assert.equal(new Set(names).size, names.length, "skills.sh compatibility output contains duplicate Skill names");

// The standard installer copies the whole directory, so prompt-only parity is insufficient.
const expectedRoot = mkdtempSync(path.join(tmpdir(), "repo-doctor-skills-parity-"));
try {
  for (const canonicalDir of canonicalDirs) {
    const slug = path.basename(canonicalDir);
    const expectedDir = path.join(expectedRoot, slug);
    const actualDir = path.join(compatibilityRoot, slug);
    writeInstallableCodexSkill(canonicalDir, expectedDir);
    const expectedFiles = walkFiles(expectedDir).map((filename) => path.relative(expectedDir, filename));
    const actualFiles = walkFiles(actualDir).map((filename) => path.relative(actualDir, filename));
    assert.deepEqual(actualFiles, expectedFiles, `${slug}: missing or extra installable resources`);
    for (const relative of expectedFiles) {
      assert.deepEqual(readFileSync(path.join(actualDir, relative)), readFileSync(path.join(expectedDir, relative)), `${slug}/${relative}: resource or invocation-policy drift`);
    }
  }
} finally {
  rmSync(expectedRoot, { recursive: true, force: true });
}

const generatedFrontmatterFiles = [
  ...walkFiles(compatibilityRoot, (filename) => path.basename(filename) === "SKILL.md"),
  ...walkFiles(path.join(root, "plugins"), (filename) => path.basename(filename) === "SKILL.md"),
];
for (const filename of generatedFrontmatterFiles) frontmatter(filename);

console.log(`Expected active Skills = ${expectedSlugs.length}`);
console.log(`Distributable Skills = ${distributableDirs.length}`);
console.log("Missing = 0");
console.log("Extra = 0");
console.log("Duplicates = 0");
console.log("Fixtures = 0");
console.log("Parse errors = 0");
