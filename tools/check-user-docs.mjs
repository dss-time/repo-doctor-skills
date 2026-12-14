import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { releaseContract } from "./release-metadata.mjs";
import { collectCatalogModel } from "./generate-skill-catalog.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const manuals = [
  "docs/USER_MANUAL.md",
  "docs/USER_MANUAL.zh-CN.md",
  "docs/SKILL_CATALOG.md",
  "docs/SKILL_CATALOG.zh-CN.md",
  "docs/WORKFLOW_COOKBOOK.md",
  "docs/WORKFLOW_COOKBOOK.zh-CN.md",
];

const entryDocuments = [
  "README.md",
  "README.zh-CN.md",
  "docs/QUICK_START.md",
  "docs/QUICK_START.zh-CN.md",
];

const supplementalUserDocuments = [
  "docs/guides/delivery-examples.md",
  "docs/guides/delivery-examples.zh-CN.md",
  "docs/ADVANCED_USAGE.md",
  "docs/ADVANCED_USAGE.zh-CN.md",
  "docs/guides/problem-to-skill.md",
  "docs/guides/problem-to-skill.zh-CN.md",
];

const releaseDocuments = [
  "docs/VERSIONING.md",
  "docs/VERSIONING.zh-CN.md",
  "docs/releases/RELEASE_NOTES_0.3.0-rc.1_HISTORY.md",
  "docs/releases/RELEASE_NOTES_0.3.0.md",
  "docs/releases/RELEASE_NOTES_0.4.0.md",
  "docs/releases/RELEASE_NOTES_0.4.1.md",
  "docs/releases/RELEASE_NOTES_0.4.1.zh-CN.md",
  "docs/releases/RELEASE_NOTES_0.5.0.md",
  "docs/releases/RELEASE_NOTES_0.5.0.zh-CN.md",
  "docs/releases/RELEASE_NOTES_0.5.1.md",
  "docs/releases/RELEASE_NOTES_0.5.1.zh-CN.md",
  "docs/releases/RELEASE_NOTES_0.6.0.md",
  "docs/releases/RELEASE_NOTES_0.6.0.zh-CN.md",
  "docs/releases/RELEASE_NOTES_0.6.1.md",
  "docs/releases/RELEASE_NOTES_0.6.1.zh-CN.md",
  "docs/releases/RELEASE_PREPARATION_0.3.0.md",
  "docs/guides/release-asset-selection.md",
  "docs/guides/release-asset-selection.zh-CN.md",
  "CHANGELOG.md",
];

const failures = [];

function fail(message) {
  failures.push(message);
}

function read(relativePath) {
  const absolutePath = path.join(root, relativePath);
  if (!existsSync(absolutePath)) {
    fail(`${relativePath}: required user document is missing`);
    return "";
  }
  return readFileSync(absolutePath, "utf8");
}

function checkCatalogDrift() {
  const result = spawnSync(process.execPath, [path.join(root, "tools", "generate-skill-catalog.mjs"), "--check"], {
    cwd: root,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    const detail = [result.stdout, result.stderr].filter(Boolean).join("\n").trim();
    fail(`generated Skill catalogs are stale${detail ? `:\n${detail}` : ""}`);
  }
}

function checkLinks(relativePath, content) {
  const linkPattern = /\[[^\]]*\]\(([^)]+)\)/g;
  for (const match of content.matchAll(linkPattern)) {
    let target = match[1].trim();
    if (target.startsWith("<") && target.endsWith(">")) target = target.slice(1, -1);
    target = target.split(/\s+['\"]/)[0];
    if (!target || target.startsWith("#") || /^(?:https?:|mailto:)/i.test(target)) continue;
    const filePart = target.split("#", 1)[0].split("?", 1)[0];
    if (!filePart) continue;
    let decoded;
    try {
      decoded = decodeURIComponent(filePart);
    } catch {
      fail(`${relativePath}: invalid percent-encoding in link ${target}`);
      continue;
    }
    const resolved = path.resolve(path.dirname(path.join(root, relativePath)), decoded);
    if (!resolved.startsWith(`${root}${path.sep}`) && resolved !== root) {
      fail(`${relativePath}: repository-relative link escapes the repository: ${target}`);
    } else if (!existsSync(resolved)) {
      fail(`${relativePath}: broken local link ${target}`);
    }
  }
}

function checkEntryLinks(relativePath, content) {
  const suffix = relativePath.endsWith("zh-CN.md") ? ".zh-CN.md" : ".md";
  const prefix = relativePath.startsWith("docs/") ? "" : "docs/";
  if (relativePath.startsWith("README")) {
    for (const basename of ["USER_MANUAL", "SKILL_CATALOG", "ADVANCED_USAGE"]) {
      const expected = `${prefix}${basename}${suffix}`;
      if (!content.includes(expected)) fail(`${relativePath}: missing user-facing entry link to ${expected}`);
    }
    if (!content.includes("CONTRIBUTING.md")) {
      fail(`${relativePath}: missing user-facing entry link to CONTRIBUTING.md`);
    }
    return;
  }
  for (const basename of ["USER_MANUAL", "SKILL_CATALOG", "WORKFLOW_COOKBOOK"]) {
    const expected = `${prefix}${basename}${suffix}`;
    if (!content.includes(expected)) fail(`${relativePath}: missing user-facing entry link to ${expected}`);
  }
}

function checkVersionPolicyEntry(relativePath, content) {
  if (relativePath.startsWith("README")) return;
  const suffix = relativePath.endsWith("zh-CN.md") ? ".zh-CN.md" : ".md";
  const prefix = relativePath.startsWith("docs/") ? "" : "docs/";
  const expected = `${prefix}VERSIONING${suffix}`;
  if (!content.includes(expected)) fail(`${relativePath}: missing version-policy entry link to ${expected}`);
}

function checkReadmeFirstScreen(relativePath, content) {
  const firstThirtyLines = content.split(/\r?\n/).slice(0, 30).join("\n");
  const forbiddenTerms = [
    "canonical",
    "packs",
    "adapters",
    "dist",
    "generated compatibility output",
    "plugin-backed distribution",
    "schema-driven pack",
  ];
  for (const term of forbiddenTerms) {
    if (firstThirtyLines.toLowerCase().includes(term)) {
      fail(`${relativePath}: first 30 lines contain maintainer term ${term}`);
    }
  }
  for (const required of ["debug-and-fix", "npx repo-doctor-skills install"]) {
    if (!firstThirtyLines.toLowerCase().includes(required)) {
      fail(`${relativePath}: first 30 lines are missing ${required}`);
    }
  }
}

function checkManualCoverage(relativePath, content) {
  const inventory = collectCatalogModel(root);
  const repoCount = inventory.packs.find((pack) => pack.metadata.id === "engineering.repo-doctor").skills.length;
  for (const match of content.matchAll(/(?:all\s+|全部\s*)(\d+)(?:\s+active Skills|\s*个 active Skill)/g)) {
    if (Number(match[1]) !== inventory.counts.skills) fail(`${relativePath}: current Full installation count must be ${inventory.counts.skills}`);
  }
  const pluginCount = content.match(/(?:engineering plugin \(|工程插件（)(\d+)/);
  if (!pluginCount || Number(pluginCount[1]) !== repoCount) fail(`${relativePath}: current engineering plugin count must be ${repoCount}`);
  const currentVersion = JSON.parse(read("package.json")).version;
  const version = currentVersion.includes("-") ? releaseContract.stableInstallVersion : currentVersion;
  const updateSection = content.split(/^### (?:Update a Codex plugin installation|更新 Codex 插件安装)\s*$/m)[1]?.split(/^## /m)[0] ?? "";
  const refs = [...updateSection.matchAll(/codex plugin marketplace add dss-time\/repo-doctor-skills --ref (v[^\s`]+)/g)].map((match) => match[1]);
  if (refs.length !== 1 || refs[0] !== `v${version}`) {
    fail(`${relativePath}: plugin update command must target project release v${version}`);
  }

  const requiredTerms = [
    "ChatGPT",
    "Codex",
    "Claude Code",
    "Cursor",
    "Qwen",
    "Kimi",
    "generic",
    "rd-*",
    "pt-*",
    "sm-*",
    "risk_level",
    "write_files",
    "2026-07-15",
  ];
  for (const term of requiredTerms) {
    if (!content.toLowerCase().includes(term.toLowerCase())) {
      fail(`${relativePath}: required platform or safety term is missing: ${term}`);
    }
  }

  const officialSources = [
    "https://learn.chatgpt.com/docs/build-skills",
    "https://learn.chatgpt.com/docs/plugins",
    "https://help.openai.com/en/articles/20001066-skills-in-chatgpt",
  ];
  for (const source of officialSources) {
    if (!content.includes(source)) fail(`${relativePath}: missing official OpenAI source ${source}`);
  }
}

function checkMachineSpecificContent(relativePath, content) {
  const forbiddenPatterns = [
    { pattern: /\/Users\/[A-Za-z0-9._-]+\//, label: "macOS user path" },
    { pattern: /\/home\/[A-Za-z0-9._-]+\//, label: "Linux user path" },
    { pattern: /[A-Za-z]:\\Users\\[^\\\s]+\\/, label: "Windows user path" },
  ];
  for (const { pattern, label } of forbiddenPatterns) {
    if (pattern.test(content)) fail(`${relativePath}: contains a machine-specific ${label}`);
  }
}

for (const relativePath of manuals) {
  const content = read(relativePath);
  checkLinks(relativePath, content);
  checkMachineSpecificContent(relativePath, content);
  if (relativePath.includes("USER_MANUAL")) checkManualCoverage(relativePath, content);
}

for (const relativePath of entryDocuments) {
  const content = read(relativePath);
  checkLinks(relativePath, content);
  checkEntryLinks(relativePath, content);
  checkVersionPolicyEntry(relativePath, content);
  if (relativePath.startsWith("README")) checkReadmeFirstScreen(relativePath, content);
}

for (const relativePath of supplementalUserDocuments) {
  const content = read(relativePath);
  checkLinks(relativePath, content);
  checkMachineSpecificContent(relativePath, content);
}

for (const relativePath of [
  "docs/USER_MANUAL.md",
  "docs/USER_MANUAL.zh-CN.md",
  "docs/MAINTAINER_CHECKLIST.md",
  "docs/MAINTAINER_CHECKLIST.zh-CN.md",
]) {
  const content = read(relativePath);
  checkVersionPolicyEntry(relativePath, content);
}

for (const relativePath of releaseDocuments) {
  const content = read(relativePath);
  checkLinks(relativePath, content);
  checkMachineSpecificContent(relativePath, content);
}

const rcReleaseNotes = read("docs/releases/RELEASE_NOTES_0.3.0-rc.1_HISTORY.md");
for (const term of ["0.3.0-rc.1", "Release Candidate", "Live-model", "UNKNOWN"]) {
  if (!rcReleaseNotes.includes(term)) fail("docs/releases/RELEASE_NOTES_0.3.0-rc.1_HISTORY.md: missing preserved RC term " + term);
}

const stableReleaseNotes = read("docs/releases/RELEASE_NOTES_0.3.0.md");
for (const term of ["0.3.0", "Stable Release", "non-prerelease", "Live-model", "UNKNOWN", "v0.3.0 only"]) {
  if (!stableReleaseNotes.includes(term)) fail("docs/releases/RELEASE_NOTES_0.3.0.md: missing stable release term " + term);
}

const previousReleaseNotes = read("docs/releases/RELEASE_NOTES_0.4.0.md");
for (const term of ["0.4.0", "Stable Release", "non-prerelease", "Live-model", "317/317", "100%", "decision-prototype", "architecture-deepening-analysis"]) {
  if (!previousReleaseNotes.includes(term)) fail("docs/releases/RELEASE_NOTES_0.4.0.md: missing release term " + term);
}

for (const relativePath of ["docs/releases/RELEASE_NOTES_0.4.1.md", "docs/releases/RELEASE_NOTES_0.4.1.zh-CN.md"]) {
  const content = read(relativePath);
  for (const term of ["0.4.1", "317/317", "v0.4.1", "SHA256SUMS", "release-asset-selection"]) {
    if (!content.includes(term)) fail(`${relativePath}: missing v0.4.1 release term ${term}`);
  }
}

for (const relativePath of ["docs/releases/RELEASE_NOTES_0.5.0.md", "docs/releases/RELEASE_NOTES_0.5.0.zh-CN.md"]) {
  const content = read(relativePath);
  for (const term of ["0.5.0", "30/30", "27/30", "v0.5.0", "SHA256SUMS", "release-asset-selection"]) {
    if (!content.includes(term)) fail(`${relativePath}: missing v0.5.0 release term ${term}`);
  }
}

for (const relativePath of ["docs/releases/RELEASE_NOTES_0.5.1.md", "docs/releases/RELEASE_NOTES_0.5.1.zh-CN.md"]) {
  const content = read(relativePath);
  for (const term of ["0.5.1", "0.5.0", "30/30", "27/30", "v0.5.1", "SHA256SUMS", "release-asset-selection"]) {
    if (!content.includes(term)) fail(`${relativePath}: missing v0.5.1 release term ${term}`);
  }
}

for (const relativePath of ["docs/releases/RELEASE_NOTES_0.6.0.md", "docs/releases/RELEASE_NOTES_0.6.0.zh-CN.md"]) {
  const content = read(relativePath);
  for (const term of ["0.6.0", "v0.6.0", "npx repo-doctor-skills install", "7", "40", "PASS"]) {
    if (!content.includes(term)) fail(`${relativePath}: missing v0.6.0 release term ${term}`);
  }
}

for (const relativePath of ["docs/releases/RELEASE_NOTES_0.6.1.md", "docs/releases/RELEASE_NOTES_0.6.1.zh-CN.md"]) {
  const content = read(relativePath);
  for (const term of ["0.6.1", "skills.sh", "npx repo-doctor-skills install", "7/7", "40/40", "YAML"]) {
    if (!content.includes(term)) fail(`${relativePath}: missing v0.6.1 release term ${term}`);
  }
}

const currentProjectVersion = JSON.parse(read("package.json")).version;
const stableReleaseTag = `v${currentProjectVersion.includes("-") ? releaseContract.stableInstallVersion : currentProjectVersion}`;
for (const relativePath of ["docs/USER_MANUAL.md", "docs/USER_MANUAL.zh-CN.md", "docs/LEGACY_CODEX_PLUGIN.md", "docs/LEGACY_CODEX_PLUGIN.zh-CN.md"]) {
  const content = read(relativePath);
  if (relativePath.includes("LEGACY_CODEX_PLUGIN") && !content.includes(`codex plugin marketplace add dss-time/repo-doctor-skills --ref ${stableReleaseTag}`)) {
    fail(`${relativePath}: missing stable marketplace tag installation (${stableReleaseTag})`);
  }
  if (!content.includes("codex plugin marketplace add dss-time/repo-doctor-skills --ref main")) {
    fail(`${relativePath}: missing explicitly separated development installation`);
  }
}

for (const filename of ["docs/ADVANCED_USAGE.md", "docs/ADVANCED_USAGE.zh-CN.md"]) {
  const currentVersion = JSON.parse(read("package.json")).version;
  const version = currentVersion.includes("-") ? releaseContract.stableInstallVersion : currentVersion;
  const firstPinned = read(filename).match(/codex plugin marketplace add dss-time\/repo-doctor-skills --ref (v[^\s`]+)/)?.[1];
  if (firstPinned !== `v${version}`) fail(`${filename}: first stable installation example must target v${version}`);
}

const changelog = read("CHANGELOG.md");
for (const heading of ["## [Unreleased]", "## [0.6.1] - 2026-08-14", "## [0.6.0] - 2026-08-11", "## [0.5.1] - 2026-08-10", "## [0.5.0] - 2026-08-07", "## [0.4.1] - 2026-08-06", "## [0.4.0] - 2026-08-06", "## [0.3.0] - 2026-07-17", "## [0.3.0-rc.1] - 2026-07-17", "## [0.2.0] - 2026-07-15", "## [0.1.0] - 2026-07-09"]) {
  if (!changelog.includes(heading)) fail(`CHANGELOG.md: missing heading ${heading}`);
}

for (const relativePath of ["docs/VERSIONING.md", "docs/VERSIONING.zh-CN.md"]) {
  const content = read(relativePath);
  for (const term of ["0.1.0", "0.2.0", "0.3.0", "0.3.0-rc.1", "0.4.0", "0.4.1", "0.5.0", "0.5.1", "0.6.0", "0.6.1", "v0.0.1", "beta", "stable", "deprecated", "draft"]) {
    if (!content.includes(term)) fail(`${relativePath}: missing version-policy term ${term}`);
  }
}

if (existsSync(path.join(root, "tools", "generate-skill-catalog.mjs"))) checkCatalogDrift();
else fail("tools/generate-skill-catalog.mjs: catalog generator is missing");

if (failures.length > 0) {
  console.error(`User documentation check failed with ${failures.length} issue(s):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`User documentation check passed (${manuals.length} manuals/catalogs, ${entryDocuments.length} entry documents, ${releaseDocuments.length} release documents).`);
