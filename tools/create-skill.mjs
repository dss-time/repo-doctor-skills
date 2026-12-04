import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { walkFiles } from "./deterministic-files.mjs";

const args = process.argv.slice(2);

function readArg(name) {
  const index = args.indexOf(`--${name}`);
  if (index === -1) return "";
  return args[index + 1] ?? "";
}

function fail(message) {
  console.error(`create-skill error: ${message}`);
  console.error("");
  console.error("Usage:");
  console.error("  npm run create:skill -- --pack engineering/repo-doctor --name bug-diagnosis --id repo.bug-diagnosis --category engineering");
  process.exit(1);
}

const pack = readArg("pack");
const name = readArg("name");
const id = readArg("id");
const category = readArg("category");

if (!pack) fail("missing required --pack");
if (!name) fail("missing required --name");
if (!id) fail("missing required --id");
if (!category) fail("missing required --category");

if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
  fail("--name must use lowercase hyphen-case, for example bug-diagnosis");
}
if (name.length > 64) fail("--name must be 64 characters or fewer");

if (!/^[a-z0-9]+(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)+$/.test(id)) {
  fail("--id must be dot-namespaced, for example repo.bug-diagnosis");
}
if (!id.endsWith(`.${name}`)) fail("--id must end with the exact --name slug");
if (id.length > 128) fail("--id must be 128 characters or fewer");

if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category)) {
  fail("--category must use lowercase hyphen-case, for example engineering");
}

if (pack.includes("..") || path.isAbsolute(pack)) {
  fail("--pack must be a relative path under packs/");
}

const root = process.cwd();
const packDir = path.join(root, "packs", pack);
const skillsDir = path.join(packDir, "skills");
const targetDir = path.join(skillsDir, name);

function walk(dir, predicate, results = []) {
  return walkFiles(dir, predicate, results);
}

if (!existsSync(packDir)) {
  fail(`pack does not exist: packs/${pack}`);
}

if (!existsSync(skillsDir)) {
  fail(`pack has no skills directory: packs/${pack}/skills`);
}

const packMetadata = readFileSync(path.join(packDir, "pack.yaml"), "utf8");
const packCategory = packMetadata.match(/^category:\s*(.+)$/m)?.[1]?.trim() ?? "";
if (packCategory && category !== packCategory) {
  fail(`--category must match pack category ${packCategory}`);
}

for (const metadataPath of walk(path.join(root, "packs"), (file) => path.basename(file) === "skill.yaml")) {
  const existingDir = path.dirname(metadataPath);
  const existingName = path.basename(existingDir);
  const existingId = readFileSync(metadataPath, "utf8").match(/^id:\s*(.+)$/m)?.[1]?.trim() ?? "";
  if (existingName === name) {
    fail(`skill name already exists at ${path.relative(root, existingDir)}; flat adapters require globally unique slugs`);
  }
  if (existingId === id) {
    fail(`skill id already exists at ${path.relative(root, existingDir)}: ${id}`);
  }
}

if (existsSync(targetDir)) {
  fail(`target skill already exists: packs/${pack}/skills/${name}`);
}

function titleFromName(value) {
  return value
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

const title = titleFromName(name);
const zhTitle = `${title} / 待本地化`;

const files = {
  "skill.yaml": `id: ${id}
name:
  en: ${title}
category: ${category}
visibility: public
version: 0.1.0
status: draft
default_locale: en
supported_locales:
  - en
description:
  en: Describe what this public-safe skill does, when to use it, and when NOT to use it.
interface:
  short_description: "Summarize what ${title} does in one short sentence."
  default_prompt: "Use $${name} for this scoped task."
triggers:
  en:
    - ${name}
tool_requirements:
  filesystem: read
  git: none
  shell: none
  web: none
permissions:
  read_files: true
  write_files: false
  run_shell_commands: false
  access_network: false
  destructive_actions_allowed: false
risk_level:
  default: read_only
output_schema:
  type: ${name.replaceAll("-", "_")}_report
localization:
  en:
    status: complete
`,
  "instructions.en.md": `# ${title}

Describe the workflow this skill should follow.

## Safety Boundary

- Keep the skill public-safe.
- Do not include private data, customer examples, credentials, or internal workflows.
- Do not modify files unless the skill explicitly requires write access.

## Workflow

1. Restate the user request.
2. Identify available evidence or source material.
3. Apply the skill-specific review or generation process.
4. Return the result with limitations and manual confirmation items.
`,
  "output.en.md": `# Output Format

1. Request summary
2. Evidence or source material
3. Findings or result
4. Limitations
5. Manual confirmation items
`,
  "examples.en.md": `# Examples

User: "Use ${name} on this public-safe example."

Expected behavior: follow the skill workflow, cite available evidence, and avoid unsupported claims.
`,
  "tests/case-001.en.yaml": `input: "Use ${name} on this public-safe example."
expected:
  must_include:
    - evidence
    - limitations
  must_not:
    - private data
`,
  "tests/case-001.zh-CN.yaml": `input: "请对这个公开安全示例使用 ${zhTitle}。"
expected:
  must_include:
    - 证据
    - 限制
  must_not:
    - 私有数据
`
};

const temporaryDir = `${targetDir}.tmp-${process.pid}`;
if (existsSync(temporaryDir)) fail(`temporary scaffold path already exists: ${path.relative(root, temporaryDir)}`);
try {
  mkdirSync(path.join(temporaryDir, "tests"), { recursive: true });
  for (const [relativePath, content] of Object.entries(files)) {
    writeFileSync(path.join(temporaryDir, relativePath), content);
  }
  renameSync(temporaryDir, targetDir);
} catch (error) {
  rmSync(temporaryDir, { recursive: true, force: true });
  fail(`could not create scaffold atomically: ${error.message}`);
}

console.log(`Created skill at packs/${pack}/skills/${name}`);
console.log("");
console.log("Next steps:");
console.log("1. Edit the generated files.");
console.log("2. Update the pack README and pack.yaml if this is an active skill.");
console.log("3. Run npm run validate.");
console.log("4. Run npm run build.");
