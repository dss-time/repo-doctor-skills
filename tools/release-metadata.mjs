import {
  existsSync,
  readFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import {
  compareNames,
  sortedDirectoryEntries,
} from "./deterministic-files.mjs";
import { discoverPackRoots } from "./sync-pack-plugin.mjs";
import { parseYamlSubset } from "./validate-yaml-schemas.mjs";
import { posixRelative, sameNames } from "./shared-utils.mjs";
import { inspectCoordinationRelease } from './check-coordination-release.mjs';
import { liveEvidenceBinding, assertLiveEvidenceBinding, treeHash } from "../evals/runners/live-evidence-binding.mjs";
import { recommendedSkills } from "../src/install.mjs";

import { caseManifest, verifyLiveReport } from "../evals/runners/incremental-live-evidence.mjs";

const scriptRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const semverPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|[A-Za-z-][0-9A-Za-z-]*))*))?$/;
const knownStatuses = new Set(["draft", "beta", "stable", "deprecated"]);
const buildActiveStatuses = new Set(["draft", "beta", "stable"]);
const releaseEligibleStatuses = new Set(["beta", "stable"]);
const maturityRank = new Map([
  ["draft", 0],
  ["beta", 1],
  ["stable", 2],
]);

function deepFreeze(value) {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export const releaseContractPath = path.join(scriptRoot, "tools", "release-contract.json");

export function loadReleaseContract(file = releaseContractPath) {
  return deepFreeze(JSON.parse(readFileSync(file, "utf8")));
}

// This is the confirmed two-layer release contract: one project release
// version plus independently evolving Pack/plugin/Skill component versions.
// Skill versions are protected against invalid values and known regressions
// without being forced to match their Pack.
export const releaseContract = loadReleaseContract();

function isSemver(value) {
  return typeof value === "string" && semverPattern.test(value);
}

function compareSemver(left, right) {
  const leftMatch = left.match(semverPattern);
  const rightMatch = right.match(semverPattern);
  if (!leftMatch || !rightMatch) return 0;
  const leftParts = leftMatch.slice(1, 4).map(Number);
  const rightParts = rightMatch.slice(1, 4).map(Number);
  for (let index = 0; index < 3; index += 1) {
    if (leftParts[index] !== rightParts[index]) return leftParts[index] - rightParts[index];
  }
  const leftPrerelease = leftMatch[4];
  const rightPrerelease = rightMatch[4];
  if (!leftPrerelease && !rightPrerelease) return 0;
  if (!leftPrerelease) return 1;
  if (!rightPrerelease) return -1;
  const leftIdentifiers = leftPrerelease.split(".");
  const rightIdentifiers = rightPrerelease.split(".");
  const length = Math.max(leftIdentifiers.length, rightIdentifiers.length);
  for (let index = 0; index < length; index += 1) {
    const leftIdentifier = leftIdentifiers[index];
    const rightIdentifier = rightIdentifiers[index];
    if (leftIdentifier === undefined) return -1;
    if (rightIdentifier === undefined) return 1;
    if (leftIdentifier === rightIdentifier) continue;
    const leftNumeric = /^\d+$/.test(leftIdentifier);
    const rightNumeric = /^\d+$/.test(rightIdentifier);
    if (leftNumeric && rightNumeric) return Number(leftIdentifier) - Number(rightIdentifier);
    if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
    return leftIdentifier.localeCompare(rightIdentifier, "en");
  }
  return 0;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function readJson(root, filename, errors) {
  const absolute = path.join(root, filename);
  if (!existsSync(absolute)) {
    errors.push(`${filename}: missing`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(absolute, "utf8"));
  } catch (error) {
    errors.push(`${filename}: invalid JSON (${error.message})`);
    return null;
  }
}

function readYaml(root, filename, errors) {
  const absolute = path.join(root, filename);
  if (!existsSync(absolute)) {
    errors.push(`${filename}: missing`);
    return null;
  }
  try {
    return parseYamlSubset(readFileSync(absolute, "utf8"));
  } catch (error) {
    errors.push(`${filename}: invalid YAML (${error.message})`);
    return null;
  }
}

function checkExactVersion(errors, label, actual, expected, kind = "version") {
  if (!isSemver(actual)) {
    errors.push(`${label}: ${kind} must be strict SemVer x.y.z[-prerelease], found ${JSON.stringify(actual)}`);
    return;
  }
  if (!isSemver(expected)) {
    errors.push(`release contract: invalid expected ${kind} ${JSON.stringify(expected)} for ${label}`);
    return;
  }
  if (actual === expected) return;
  if (compareSemver(actual, expected) < 0) {
    errors.push(`${label}: ${kind} ${actual} regresses below release contract ${expected}`);
  } else {
    errors.push(`${label}: ${kind} mismatch; release contract is ${expected}, found ${actual}`);
  }
}

function skillDirectories(packRoot) {
  const skillsRoot = path.join(packRoot, "skills");
  if (!existsSync(skillsRoot)) return [];
  return sortedDirectoryEntries(skillsRoot)
    .filter((entry) => entry.isDirectory() && existsSync(path.join(skillsRoot, entry.name, "skill.yaml")))
    .map((entry) => entry.name);
}

function pluginSkillDirectories(pluginRoot) {
  const skillsRoot = path.join(pluginRoot, "skills");
  if (!existsSync(skillsRoot)) return [];
  return sortedDirectoryEntries(skillsRoot)
    .filter((entry) => entry.isDirectory() && existsSync(path.join(skillsRoot, entry.name, "SKILL.md")))
    .map((entry) => entry.name);
}

function auditPackage(root, contract, errors) {
  const packageJson = readJson(root, "package.json", errors);
  if (!packageJson) return;
  if (!isSemver(packageJson.version)) {
    errors.push(`package.json: project version must be strict SemVer x.y.z[-prerelease], found ${JSON.stringify(packageJson.version)}`);
  } else if (packageJson.version !== contract.projectVersion) {
    const relation = compareSemver(packageJson.version, contract.projectVersion) < 0
      ? "regresses below"
      : "differs from";
    errors.push(`package.json: project version mismatch; ${packageJson.version} ${relation} release contract ${contract.projectVersion}`);
  }

  const lockPath = path.join(root, "package-lock.json");
  if (!existsSync(lockPath)) return;
  const lock = readJson(root, "package-lock.json", errors);
  if (!lock) return;
  checkExactVersion(errors, "package-lock.json", lock.version, contract.projectVersion, "project version");
  if (lock.packages && Object.hasOwn(lock.packages, "")) {
    checkExactVersion(
      errors,
      'package-lock.json packages[""]',
      lock.packages[""].version,
      contract.projectVersion,
      "project version",
    );
  }
}

function auditPacks(root, contract, errors) {
  const packsRoot = path.join(root, "packs");
  const actualPackRoots = discoverPackRoots(packsRoot);
  const actualById = new Map();
  for (const packRoot of actualPackRoots) {
    const relative = posixRelative(root, path.join(packRoot, "pack.yaml"));
    const metadata = readYaml(root, relative, errors);
    if (!metadata || typeof metadata.id !== "string") continue;
    if (actualById.has(metadata.id)) errors.push(`${relative}: duplicate active Pack id ${metadata.id}`);
    else actualById.set(metadata.id, { root: packRoot, relative, metadata });
  }

  const expectedIds = new Set(contract.packs.map((pack) => pack.id));
  for (const id of actualById.keys()) {
    if (!expectedIds.has(id)) errors.push(`packs: unexpected active Pack ${id}`);
  }

  const results = new Map();
  const globalActiveSlugs = new Map();
  for (const expected of contract.packs) {
    const actual = actualById.get(expected.id);
    const expectedRoot = path.resolve(packsRoot, ...expected.path.split("/"));
    if (!actual) {
      errors.push(`packs/${expected.path}/pack.yaml: missing active Pack ${expected.id}`);
      continue;
    }
    if (path.resolve(actual.root) !== expectedRoot) {
      errors.push(`${actual.relative}: Pack ${expected.id} must be located at packs/${expected.path}`);
    }
    checkExactVersion(errors, actual.relative, actual.metadata.version, expected.version, "Pack version");
    if (!knownStatuses.has(actual.metadata.status)) {
      errors.push(`${actual.relative}: unknown Pack status ${JSON.stringify(actual.metadata.status)}`);
    } else if (!releaseEligibleStatuses.has(actual.metadata.status)) {
      errors.push(`${actual.relative}: active release Pack must be beta or stable, found ${actual.metadata.status}`);
    }

    if (!Array.isArray(actual.metadata.skills)) {
      errors.push(`${actual.relative}: skills must be a sequence`);
      continue;
    }
    if (new Set(actual.metadata.skills).size !== actual.metadata.skills.length) {
      errors.push(`${actual.relative}: skills must not contain duplicates`);
    }

    const actualSlugs = skillDirectories(actual.root);
    const metadataBySlug = new Map();
    for (const slug of actualSlugs) {
      const relative = posixRelative(root, path.join(actual.root, "skills", slug, "skill.yaml"));
      const metadata = readYaml(root, relative, errors);
      if (!metadata) continue;
      metadataBySlug.set(slug, metadata);
      if (!isSemver(metadata.version)) {
        errors.push(`${relative}: Skill version must be strict SemVer x.y.z[-prerelease], found ${JSON.stringify(metadata.version)}`);
      } else {
        const floor = contract.skillVersionFloorOverrides[metadata.id] ?? contract.skillVersionFloor;
        if (!isSemver(floor)) {
          errors.push(`release contract: invalid Skill version floor ${JSON.stringify(floor)} for ${metadata.id}`);
        } else if (compareSemver(metadata.version, floor) < 0) {
          errors.push(`${relative}: Skill version ${metadata.version} regresses below independent floor ${floor}`);
        }
      }
      if (!knownStatuses.has(metadata.status)) {
        errors.push(`${relative}: unknown Skill status ${JSON.stringify(metadata.status)}`);
      } else if (metadata.status === "draft") {
        errors.push(`${relative}: active release Skill must not remain draft`);
      }
    }

    for (const slug of actual.metadata.skills) {
      if (!metadataBySlug.has(slug)) errors.push(`${actual.relative}: lists missing canonical Skill ${slug}`);
    }
    const listed = new Set(actual.metadata.skills);
    const buildActiveSlugs = actualSlugs.filter((slug) => buildActiveStatuses.has(metadataBySlug.get(slug)?.status));
    const releaseEligibleSlugs = actualSlugs.filter((slug) => releaseEligibleStatuses.has(metadataBySlug.get(slug)?.status));
    for (const slug of buildActiveSlugs) {
      if (!listed.has(slug)) errors.push(`${actual.relative}: does not list active canonical Skill ${slug}`);
      const previous = globalActiveSlugs.get(slug);
      if (previous) errors.push(`${actual.relative}: active Skill slug ${slug} is already used by ${previous}`);
      else globalActiveSlugs.set(slug, actual.relative);
    }
    if (releaseEligibleSlugs.length !== expected.activeSkillCount) {
      errors.push(`${actual.relative}: expected ${expected.activeSkillCount} beta/stable Skills, found ${releaseEligibleSlugs.length}`);
    }
    if (releaseEligibleSlugs.length === 0) {
      errors.push(`${actual.relative}: active release Pack has no beta/stable Skills`);
    } else if (maturityRank.has(actual.metadata.status)) {
      const lowestSkillRank = Math.min(
        ...releaseEligibleSlugs.map((slug) => maturityRank.get(metadataBySlug.get(slug).status)),
      );
      if (maturityRank.get(actual.metadata.status) > lowestSkillRank) {
        errors.push(`${actual.relative}: Pack status ${actual.metadata.status} is higher than its least-mature active Skill`);
      }
    }

    results.set(expected.id, {
      expected,
      root: actual.root,
      metadata: actual.metadata,
      buildActiveSlugs,
      releaseEligibleSlugs,
      deprecatedSlugs: actualSlugs.filter((slug) => metadataBySlug.get(slug)?.status === "deprecated"),
    });
  }
  return results;
}

function auditTemplate(root, contract, errors) {
  const templateRoot = path.join(root, "packs", ...contract.template.path.split("/"));
  const relativePack = posixRelative(root, path.join(templateRoot, "pack.yaml"));
  const pack = readYaml(root, relativePack, errors);
  if (!pack) return;
  checkExactVersion(errors, relativePack, pack.version, contract.template.packVersion, "template Pack version");
  if (pack.status !== "draft") errors.push(`${relativePack}: template Pack must remain draft, found ${pack.status}`);
  const slugs = skillDirectories(templateRoot);
  if (slugs.length !== contract.template.skillCount) {
    errors.push(`${relativePack}: expected ${contract.template.skillCount} template Skills, found ${slugs.length}`);
  }
  for (const slug of slugs) {
    const relative = posixRelative(root, path.join(templateRoot, "skills", slug, "skill.yaml"));
    const metadata = readYaml(root, relative, errors);
    if (!metadata) continue;
    checkExactVersion(errors, relative, metadata.version, contract.template.skillVersion, "template Skill version");
    if (metadata.status !== "draft") errors.push(`${relative}: template Skill must remain draft, found ${metadata.status}`);
  }
}

function auditPluginsAndMarketplace(root, contract, packResults, errors) {
  const expectedPlugins = new Map(
    contract.packs
      .filter((pack) => pack.plugin)
      .map((pack) => [pack.plugin.name, pack]),
  );
  const pluginsRoot = path.join(root, "plugins");
  const actualPluginNames = existsSync(pluginsRoot)
    ? sortedDirectoryEntries(pluginsRoot)
        .filter((entry) => entry.isDirectory() && existsSync(path.join(pluginsRoot, entry.name, ".codex-plugin", "plugin.json")))
        .map((entry) => entry.name)
    : [];
  for (const name of actualPluginNames) {
    if (!expectedPlugins.has(name)) errors.push(`plugins/${name}: unexpected release plugin manifest`);
  }

  for (const [name, packContract] of expectedPlugins) {
    const manifestPath = `plugins/${name}/.codex-plugin/plugin.json`;
    const manifest = readJson(root, manifestPath, errors);
    if (!manifest) continue;
    if (manifest.name !== name) errors.push(`${manifestPath}: plugin name must be ${name}`);
    checkExactVersion(errors, manifestPath, manifest.version, packContract.plugin.version, "plugin version");
    if (packContract.plugin.version !== packContract.version) {
      errors.push(`release contract: plugin ${name} and Pack ${packContract.id} must share a release-channel version`);
    }
    const result = packResults.get(packContract.id);
    if (!result) continue;
    const actualSkills = pluginSkillDirectories(path.join(root, "plugins", name));
    if (!sameNames(actualSkills, result.buildActiveSlugs)) {
      errors.push(`${manifestPath}: plugin Skill set must exactly match active canonical Skills; deprecated Skills must stay excluded`);
    }
  }

  const marketplace = readJson(root, contract.marketplacePath, errors);
  if (!marketplace) return;
  const entries = Array.isArray(marketplace.plugins) ? marketplace.plugins : [];
  if (!Array.isArray(marketplace.plugins)) errors.push(`${contract.marketplacePath}: plugins must be an array`);
  const names = entries.map((entry) => entry?.name).filter((name) => typeof name === "string");
  if (new Set(names).size !== names.length) errors.push(`${contract.marketplacePath}: duplicate plugin entries`);
  if (!sameNames(names, expectedPlugins.keys())) {
    errors.push(`${contract.marketplacePath}: plugin entries must exactly match release plugins`);
  }
  for (const entry of entries) {
    if (!entry || typeof entry.name !== "string") continue;
    if (Object.hasOwn(entry, "version") || Object.hasOwn(entry.source ?? {}, "version")) {
      errors.push(`${contract.marketplacePath}: ${entry.name} must inherit version from its plugin manifest, not declare a marketplace version`);
    }
    const expectedPath = `./plugins/${entry.name}`;
    if (entry.source?.path !== expectedPath) {
      errors.push(`${contract.marketplacePath}: ${entry.name} source.path must be ${expectedPath}`);
    }
  }
}

function auditChangelog(root, contract, errors) {
  const absolute = path.join(root, contract.changelogPath);
  if (!existsSync(absolute)) {
    errors.push(`${contract.changelogPath}: missing`);
    return;
  }
  const content = readFileSync(absolute, "utf8");
  const unreleased = content.match(/^## \[?Unreleased\]?\s*$/m);
  if (!unreleased) errors.push(`${contract.changelogPath}: must retain an Unreleased section`);

  const version = escapeRegExp(contract.projectVersion);
  const date = escapeRegExp(contract.releaseDate);
  const releasePattern = new RegExp(`^## \\[?${version}\\]? - ${date}\\s*$`, "m");
  const release = content.match(releasePattern);
  if (!release) {
    errors.push(`${contract.changelogPath}: missing formal ${contract.projectVersion} section dated ${contract.releaseDate}`);
    return;
  }
  if (unreleased && unreleased.index > release.index) {
    errors.push(`${contract.changelogPath}: Unreleased must appear before ${contract.projectVersion}`);
  }
  const sectionStart = release.index + release[0].length;
  const nextSection = content.slice(sectionStart).search(/\n## /);
  const section = nextSection === -1
    ? content.slice(sectionStart)
    : content.slice(sectionStart, sectionStart + nextSection);
  for (const heading of ["Added", "Changed", "Fixed", "Security", "Documentation"]) {
    if (!new RegExp(`^### ${heading}\\s*$`, "m").test(section)) {
      errors.push(`${contract.changelogPath}: ${contract.projectVersion} section is missing ### ${heading}`);
    }
  }

  const historicalVersion = escapeRegExp(contract.historicalProjectVersion);
  const historicalDate = escapeRegExp(contract.historicalReleaseDate);
  const historicalPattern = new RegExp(`^## \\[?${historicalVersion}\\]? - ${historicalDate}\\s*$`, "m");
  const historical = content.match(historicalPattern);
  if (!historical) {
    errors.push(
      `${contract.changelogPath}: missing historical ${contract.historicalProjectVersion} section dated ${contract.historicalReleaseDate}`,
    );
  } else {
    const historicalStart = historical.index + historical[0].length;
    const historicalNext = content.slice(historicalStart).search(/\n## /);
    const historicalSection = historicalNext === -1
      ? content.slice(historicalStart)
      : content.slice(historicalStart, historicalStart + historicalNext);
    const historicalTagNote = historicalSection
      .split(/\r?\n/)
      .some((line) => (
        line.includes(contract.historicalTag)
        && /historical/i.test(line)
        && /(?:error|mismatch)/i.test(line)
      ));
    if (!historicalTagNote) {
      errors.push(
        `${contract.changelogPath}: historical section must explicitly record tag ${contract.historicalTag} as an error/mismatch`,
      );
    }
  }

  for (const label of ["Unreleased", contract.projectVersion, contract.historicalProjectVersion]) {
    if (!new RegExp(`^\\[${escapeRegExp(label)}\\]:\\s+https?://`, "m").test(content)) {
      errors.push(`${contract.changelogPath}: missing comparison/release link for ${label}`);
    }
  }
}

function auditReleaseDocument(root, contract, errors) {
  const relative = contract.releaseDocument ?? contract.releaseCandidateDocument;
  if (!relative) {
    errors.push("release contract: releaseDocument is required");
    return;
  }
  const absolute = path.join(root, relative);
  if (!existsSync(absolute)) {
    errors.push(`${relative}: missing`);
    return;
  }
  const content = readFileSync(absolute, "utf8");
  const title = content.split("\n", 1)[0];
  if (!title.includes(contract.projectVersion)) {
    errors.push(`${relative}: title must identify project version ${contract.projectVersion}`);
  }
  if (contract.releaseChannel === "stable") {
    if (!/(?:stable release|正式稳定|non-prerelease)/i.test(content)) {
      errors.push(`${relative}: must describe the artifact as a stable non-prerelease`);
    }
  } else if (!/(?:release candidate|候选版本|发布候选)/i.test(content)) {
    errors.push(`${relative}: must describe the artifact as a Release Candidate`);
  }
  if (contract.liveModelStatus === "UNKNOWN") {
    if (!/Live-model/i.test(content) || !/UNKNOWN/.test(content)) {
      errors.push(`${relative}: must disclose Live-model routing accuracy as UNKNOWN`);
    }
  } else if (contract.liveModelStatus === "PASS") {
    if (!/Live-model[\s\S]{0,200}(?:PASS|100%)/i.test(content)) {
      errors.push(`${relative}: must record Live-model validation as PASS or 100%`);
    }
    if (/Live-model[\s\S]{0,120}UNKNOWN/i.test(content)) {
      errors.push(`${relative}: must not describe final Live-model validation as UNKNOWN`);
    }
  } else if (contract.liveModelStatus === "BLOCKED") {
    if (!/Live-model/i.test(content) || !/BLOCKED/.test(content)) {
      errors.push(`${relative}: must disclose Live-model validation as BLOCKED`);
    }
  }
  if (!content.includes(`v${contract.projectVersion}`)) {
    errors.push(`${relative}: must record release tag v${contract.projectVersion}`);
  }
}

// Hash the published inputs, independent of Git history or tag availability in CI.
export function waiverContentDigest(root, version, record) {
  const directories = ["packs", "skills", "plugins", "adapters", "bin",
    ...(version === "0.12.0" ? ["scripts"] : ["src", "tools"])];
  const digest = createHash("sha256");
  for (const directory of directories) {
    digest.update(JSON.stringify([directory, treeHash(path.join(root, directory))]));
  }
  for (const file of ["package.json", "package-lock.json", record]) {
    const bytes = readFileSync(path.join(root, file));
    digest.update(JSON.stringify([file, createHash("sha256").update(bytes).digest("hex")]));
  }
  return digest.digest("hex");
}

// Computed from the corresponding published v<version> Git archives only.
// Never refresh these pins from a development checkout.
const historicalWaivedStableVersions = new Map([
  ["0.12.0", "e9022484b976c6cd868ad8ed6ea65d0733f351da5b36c058592a8661946fdc91"],
  ["0.13.0", "b734993c356ccd870650af47bdcfbfb3e6e4d515cfac57d4aae67a720abe43ee"],
  ["0.14.0", "a37b35e9a225d4655299120ede63eb216b1eaa81e70e8b7e87e5096c2e1f9a32"],
  ["0.15.0", "d6125cb960b1b628649587f5fabc2bbfc85bb3371e00b38d073ab1b63177769b"],
  ["0.15.1", "704474dd45852ffbeaa8cc9eab01d5b5c859316ca7523e2a9c8f447a7fbd2431"],
]);

function auditLiveModelWaiver(root, contract, errors) {
  if (contract.releaseChannel !== "stable" || contract.liveModelStatus !== "UNKNOWN") return;
  if (!historicalWaivedStableVersions.has(contract.projectVersion)) {
    errors.push(
      `release contract: stable releases after 0.15.1 (${contract.projectVersion}) cannot waive Live-model validation; pass CORE_VERIFIED or PASS, or publish on the beta channel`,
    );
    return;
  }
  const waiver = contract.liveModelWaiver;
  if (!waiver || waiver.authorized !== true) {
    errors.push("release contract: stable release with UNKNOWN Live-model status requires an explicit maintainer waiver");
    return;
  }
  if (waiver.version !== contract.projectVersion) {
    errors.push(`release contract: Live-model waiver must be limited to ${contract.projectVersion}`);
  }
  if (!["live-model-status-only", "live-model-and-coordination-status-only"].includes(waiver.scope)) {
    errors.push("release contract: Live-model waiver scope is invalid");
  }
  if (typeof waiver.record !== "string" || !waiver.record) {
    errors.push("release contract: Live-model waiver must name an auditable record");
    return;
  }
  const absolute = path.join(root, waiver.record);
  if (!existsSync(absolute)) {
    errors.push(`${waiver.record}: Live-model waiver record is missing`);
    return;
  }
  const content = readFileSync(absolute, "utf8");
  const requiredStatements = [
    `stable release target: ${contract.projectVersion}`,
    `live model status: ${contract.liveModelStatus}`,
    "maintainer waiver: explicitly authorized",
    `waiver scope: v${contract.projectVersion} only`,
  ];
  for (const statement of requiredStatements) {
    if (!content.toLowerCase().includes(statement.toLowerCase())) {
      errors.push(`${waiver.record}: missing auditable waiver statement ${statement}`);
    }
  }
  if (!/(?:must not|does not|不得|不能).{0,80}(?:schema|test|security|permission|build)/is.test(content)) {
    errors.push(`${waiver.record}: waiver must explicitly preserve non-Live-model release gates`);
  }
  try {
    const digest = waiverContentDigest(root, contract.projectVersion, waiver.record);
    if (digest !== historicalWaivedStableVersions.get(contract.projectVersion)) {
      errors.push(`${waiver.record}: waiver does not match the original v${contract.projectVersion} release content`);
    }
  } catch (error) {
    errors.push(`${waiver.record}: cannot verify historical release content: ${error.message}`);
  }
}

function auditBetaCoordinationWaiver(root, contract, errors) {
  const waiver = contract.coordinationWaiver;
  if (!waiver) return false;
  if (contract.projectVersion !== "0.13.0-beta.1" || waiver.version !== contract.projectVersion
    || contract.releaseChannel !== "beta" || contract.liveModelStatus !== "UNKNOWN"
    || contract.releaseDate !== "2026-12-03" || waiver.authorized !== true || waiver.scope !== "coordination-only"
    || waiver.record !== "docs/releases/RELEASE_WAIVER_0.13.0-beta.1.md") {
    errors.push("release contract: coordination waiver is valid only for the authorized v0.13.0-beta.1 beta release");
    return false;
  }
  const filename = path.join(root, waiver.record);
  if (!existsSync(filename)) {
    errors.push(`${waiver.record}: coordination waiver record is missing`);
    return false;
  }
  const record = readFileSync(filename, "utf8");
  const required = [
    "Beta release target: v0.13.0-beta.1",
    "Maintainer waiver: explicitly authorized on 2026-12-03",
    "Waiver scope: coordination gate only for v0.13.0-beta.1",
    "Coordination acceptance: incomplete (review-core BLOCKED)",
    "Full-corpus Live-model status: UNKNOWN",
    "All other release gates remain mandatory.",
  ];
  if (required.some(statement => !record.includes(statement))) {
    errors.push(`${waiver.record}: missing auditable coordination waiver statements`);
    return false;
  }
  return true;
}

export function promotionEvidenceVersion(root, contract, errors) {
  const version = contract.liveModelEvidenceVersion ?? contract.projectVersion;
  if (!contract.promotionRecord) return contract.projectVersion;
  const record = readJson(root, contract.promotionRecord, errors);
  if (!record) return contract.projectVersion;
  const fail = message => errors.push(`${contract.promotionRecord}: ${message}`);
  const sourceVersion = version.match(semverPattern);
  const targetVersion = contract.projectVersion.match(semverPattern);
  const prereleasePromotion = record.scope === "equivalent-prerelease-promotion"
    && version.includes("-") && version.split("-")[0] === contract.projectVersion;
  const documentationPatch = record.scope === "equivalent-documentation-patch"
    && sourceVersion && targetVersion && !sourceVersion[4] && !targetVersion[4]
    && sourceVersion[1] === targetVersion[1] && sourceVersion[2] === targetVersion[2]
    && Number(targetVersion[3]) === Number(sourceVersion[3]) + 1;
  if (record.schema_version !== 1 || contract.releaseChannel !== "stable"
      || record.target_version !== contract.projectVersion || record.source_version !== version
      || !(prereleasePromotion || documentationPatch)
      || record.source_tag !== `v${version}` || !/^[0-9a-f]{40}$/.test(record.source_commit ?? "")
      || !record.authorization) {
    fail("invalid version-scoped evidence promotion");
  }
  try { assertLiveEvidenceBinding(record.content_binding, liveEvidenceBinding(root)); }
  catch (error) { fail(error.message); }
  const manifest = readJson(root, "package.json", errors);
  if (manifest) {
    const { version: ignoredVersion, ...runtimeManifest } = manifest;
    if (JSON.stringify(runtimeManifest) !== JSON.stringify(record.package_manifest_without_version)) fail("package manifest changed beyond its version");
  }
  for (const filename of ["bin/repo-doctor-skills.mjs", "src/install.mjs"]) {
    if (!existsSync(path.join(root, filename)) || createHash("sha256").update(readFileSync(path.join(root, filename))).digest("hex") !== record.runtime_files?.[filename]) {
      fail(`${filename}: published runtime changed`);
    }
  }
  for (const filename of [contract.liveModelReport, contract.coordinationReport].filter(Boolean)) {
    if (!existsSync(path.join(root, filename)) || createHash("sha256").update(readFileSync(path.join(root, filename))).digest("hex") !== record.evidence_reports?.[filename]) {
      fail(`${filename}: source evidence changed`);
    }
  }
  return version;
}

function auditLiveModelEvidence(root, contract, errors, eligibleEvidenceVersion, waived) {
  const releaseEligibleLiveStatuses = new Set(["PASS", "CORE_VERIFIED"]);
  if (contract.releaseChannel !== "stable" && !releaseEligibleLiveStatuses.has(contract.liveModelStatus)) return;
  if (waived) return;
  if (!releaseEligibleLiveStatuses.has(contract.liveModelStatus)) {
    errors.push(
      `release contract: Live-model status ${contract.liveModelStatus} is not release-eligible; expected PASS or CORE_VERIFIED`,
    );
    return;
  }
  if (typeof contract.liveModelReport !== "string" || !contract.liveModelReport) {
    errors.push(`release contract: ${contract.liveModelStatus} Live-model status requires a machine-readable report`);
    return;
  }
  const report = readJson(root, contract.liveModelReport, errors);
  if (!report) return;
  try {
    assertLiveEvidenceBinding(report.content_binding, liveEvidenceBinding(root));
  } catch (error) {
    errors.push(`${contract.liveModelReport}: ${error.message}`);
  }
  const evidenceVersion = contract.liveModelEvidenceVersion ?? contract.projectVersion;
  if (evidenceVersion !== eligibleEvidenceVersion) {
    errors.push("release contract: Live-model evidence must belong to the current project version");
  }
  if (report.project_version !== evidenceVersion) {
    errors.push(
      `${contract.liveModelReport}: evidence version must be ${evidenceVersion}, found ${report.project_version}`,
    );
  }
  const expectedResult = contract.liveModelStatus === "CORE_VERIFIED"
    ? new Set(["PASS", "CORE_VERIFIED"])
    : new Set(["PASS"]);
  if (!expectedResult.has(report.result)) {
    errors.push(`${contract.liveModelReport}: final result must be ${[...expectedResult].join(" or ")}, found ${report.result}`);
  }
  if (contract.liveModelStatus === "CORE_VERIFIED" && !contract.liveModelPublicKey) {
    errors.push("release contract: CORE_VERIFIED Live-model status requires a configured liveModelPublicKey");
    return;
  }
  if (contract.liveModelPublicKey || report.case_evidence || report.signature) {
    try {
      if (!contract.liveModelPublicKey) throw new Error("No trusted Live-model public key configured");
      const fullEntries = caseManifest(root);
      const coreSet = new Set(recommendedSkills);
      const requiredEntries = contract.liveModelStatus === "CORE_VERIFIED"
        ? fullEntries.filter(entry => entry.skills.some(slug => coreSet.has(slug)))
        : fullEntries;
      verifyLiveReport(report, readFileSync(path.join(root, contract.liveModelPublicKey)), {
        entries: requiredEntries,
      });
    } catch (error) {
      errors.push(`${contract.liveModelReport}: ${error.message}`);
    }
    return;
  }
  const expectedCases = contract.expectedLiveModelCases ?? 317;
  if (report.summary?.total !== expectedCases
    || report.summary?.passed !== expectedCases
    || report.summary?.failed !== 0
    || report.summary?.blocked !== 0) {
    errors.push(`${contract.liveModelReport}: expected ${expectedCases}/${expectedCases} PASS with zero failed or blocked cases`);
  }
}

export function inspectReleaseMetadata(root = scriptRoot, contract = releaseContract, { development = false } = {}) {
  const resolvedRoot = path.resolve(root);
  const errors = [];
  const historicalContract = contract;
  if (development) {
    const project = readJson(resolvedRoot, "package.json", errors);
    const packs = contract.packs.filter((pack) =>
      existsSync(path.join(resolvedRoot, "packs", pack.path, "pack.yaml")),
    ).map((pack) => {
      const metadata = readYaml(resolvedRoot, `packs/${pack.path}/pack.yaml`, errors);
      const version = metadata?.version ?? pack.version;
      if (isSemver(version) && compareSemver(version, pack.version) < 0) {
        errors.push(`packs/${pack.path}: Pack version regresses below release contract ${pack.version}`);
      }
      const activeSkillCount = skillDirectories(path.join(resolvedRoot, "packs", pack.path))
        .filter((slug) => releaseEligibleStatuses.has(readYaml(resolvedRoot, `packs/${pack.path}/skills/${slug}/skill.yaml`, errors)?.status)).length;
      return { ...pack, version, activeSkillCount, plugin: pack.plugin ? { ...pack.plugin, version } : null };
    });
    if (isSemver(project?.version) && compareSemver(project.version, contract.projectVersion) < 0) {
      errors.push(`package.json: project version regresses below release contract ${contract.projectVersion}`);
    }
    contract = { ...contract, projectVersion: project?.version ?? contract.projectVersion, packs };
  }
  auditPackage(resolvedRoot, contract, errors);
  const packResults = auditPacks(resolvedRoot, contract, errors);
  auditTemplate(resolvedRoot, contract, errors);
  auditPluginsAndMarketplace(resolvedRoot, contract, packResults, errors);
  auditChangelog(resolvedRoot, development ? historicalContract : contract, errors);
  if (!development) {
    auditReleaseDocument(resolvedRoot, contract, errors);
    const liveWaiverErrors = [];
    auditLiveModelWaiver(resolvedRoot, contract, liveWaiverErrors);
    errors.push(...liveWaiverErrors);
    const eligibleEvidenceVersion = promotionEvidenceVersion(resolvedRoot, contract, errors);
    const waived = contract.releaseChannel === "stable" && contract.liveModelStatus === "UNKNOWN"
      && liveWaiverErrors.length === 0;
    auditLiveModelEvidence(resolvedRoot, contract, errors, eligibleEvidenceVersion, waived);
    const waiver = contract.liveModelWaiver;
    const coordinationWaived = waived && waiver?.scope === "live-model-and-coordination-status-only";
    const betaCoordinationWaived = auditBetaCoordinationWaiver(resolvedRoot, contract, errors);
    if (contract.coordinationReport && !coordinationWaived && !betaCoordinationWaived) {
      const report = readJson(resolvedRoot, contract.coordinationReport, errors);
      if (report) errors.push(...inspectCoordinationRelease(resolvedRoot, report, eligibleEvidenceVersion));
    }
  }
  return {
    errors: errors.sort(compareNames),
    summary: {
      projectVersion: contract.projectVersion,
      packs: packResults.size,
      activeSkills: [...packResults.values()]
        .reduce((total, pack) => total + pack.releaseEligibleSlugs.length, 0),
      plugins: contract.packs.filter((pack) => pack.plugin).length,
    },
  };
}

function parseArguments(argv) {
  const options = { check: false, root: scriptRoot, development: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--check") options.check = true;
    else if (argument === "--development") options.development = true;
    else if (argument === "--root") {
      const value = argv[index + 1];
      if (!value) throw new Error("--root requires a path");
      options.root = path.resolve(value);
      index += 1;
    } else throw new Error(`unknown argument: ${argument}`);
  }
  if (!options.check) {
    throw new Error("release metadata is read-only; pass --check (no apply mode is provided)");
  }
  return options;
}

function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(`Release metadata check failed:\n- ${error.message}`);
    process.exit(1);
  }
  const result = inspectReleaseMetadata(options.root, releaseContract, options);
  if (options.development) console.log("Development consistency only; formal release readiness is not checked.");
  if (result.errors.length > 0) {
    console.error(`Release metadata check failed with ${result.errors.length} issue(s):`);
    for (const error of result.errors) console.error(`- ${error}`);
    process.exit(1);
  }
  console.log(
    `Release metadata check passed for project ${result.summary.projectVersion} `
      + `(${result.summary.packs} Packs, ${result.summary.activeSkills} active Skills, ${result.summary.plugins} plugins).`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
