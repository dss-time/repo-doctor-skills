import {
  cpSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  lstatSync,
  renameSync,
  rmSync,
} from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  installationStatePaths,
  legacySkillSlugs,
  readInstallationState,
  recordInstallation,
  removeInstallationEntries,
} from "./installation-state.mjs";
import { withLock } from "./local-state-files.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const legacySkillSet = new Set(legacySkillSlugs);

export const recommendedSkills = Object.freeze([
  "debug-and-fix",
  "scan-and-fix",
  "review-and-harden",
  "bug-root-cause-analysis",
  "change-impact-analysis",
  "safe-fix-implementation",
  "safe-code-review",
]);

function option(args, name) {
  const index = args.indexOf(name);
  return index === -1 ? null : args[index + 1];
}

export function installerUsage(command = "repo-doctor-skills install") {
  return [
    `Usage: ${command} [--preset recommended|full | --skill SLUG] [--language en|zh-CN] [--agent codex|claude|shared] [--target-dir PATH] [--prune] [--force]`,
    "",
    "Defaults to the Recommended preset. Use --target-dir for an explicit isolated destination.",
    "Default installation already includes English rules with Chinese trigger summaries and reply-in-user-language instructions.",
    "--language zh-CN installs identical files offline and only switches installer messages and installation metadata.",
    "The installer works completely offline and never calls an external translation service.",
    "--prune removes retired or renamed legacy Repo Doctor Skills in the target without touching unrelated third-party Skills.",
    "Reinstalling replaces selected same-name Skills, including local edits. Identical content is skipped.",
    "--force is accepted for compatibility. Replacement is already the default.",
    "Without a reliable Agent signal, the target defaults to the shared ~/.agents/skills directory.",
  ].join("\n");
}

export function uninstallerUsage(command = "repo-doctor-skills uninstall") {
  return [
    `Usage: ${command} (--skill SLUG | --all) [--agent codex|claude|shared] [--target-dir PATH]`,
    "",
    "Removes one Repo Doctor Skill (--skill) or all Repo Doctor Skills (--all) from the target directory.",
    "Unrelated third-party Skills and symlinks are never removed.",
  ].join("\n");
}

class InstallerUsageError extends Error {
  constructor(message) {
    super(message);
    this.exitCode = 2;
  }
}

function validateArguments(args) {
  const values = new Set(["--preset", "--skill", "--language", "--agent", "--target-dir"]);
  const flags = new Set(["--force", "--prune"]);
  const seen = new Set();
  for (let i = 0; i < args.length; i += 1) {
    const flag = args[i];
    if ((!values.has(flag) && !flags.has(flag)) || seen.has(flag)) throw new InstallerUsageError(`Unknown or repeated option ${JSON.stringify(flag)}.`);
    seen.add(flag);
    if (values.has(flag) && (!args[++i] || args[i].startsWith("--"))) throw new InstallerUsageError(`Missing value for ${flag}.`);
  }
  if (seen.has("--skill") && seen.has("--preset")) throw new InstallerUsageError("Choose --skill or --preset, not both.");
}

function validateUninstallArguments(args) {
  const values = new Set(["--skill", "--agent", "--target-dir"]);
  const flags = new Set(["--all"]);
  const seen = new Set();
  for (let i = 0; i < args.length; i += 1) {
    const flag = args[i];
    if ((!values.has(flag) && !flags.has(flag)) || seen.has(flag)) throw new InstallerUsageError(`Unknown or repeated option ${JSON.stringify(flag)}.`);
    seen.add(flag);
    if (values.has(flag) && (!args[++i] || args[i].startsWith("--"))) throw new InstallerUsageError(`Missing value for ${flag}.`);
  }
  if (seen.has("--skill") === seen.has("--all")) {
    throw new InstallerUsageError("Choose either --skill SLUG or --all.");
  }
}

function sameTree(left, right) {
  const a = lstatSync(left), b = lstatSync(right);
  if (a.isSymbolicLink() || b.isSymbolicLink()) return false;
  if (a.isFile() && b.isFile()) return readFileSync(left).equals(readFileSync(right)) && (a.mode & 0o111) === (b.mode & 0o111);
  if (!a.isDirectory() || !b.isDirectory()) return false;
  const names = readdirSync(left).sort();
  return JSON.stringify(names) === JSON.stringify(readdirSync(right).sort())
    && names.every((name) => sameTree(path.join(left, name), path.join(right, name)));
}

export function targetFromAgent(agent, env, home) {
  if (agent === "codex") return path.join(path.resolve(env.CODEX_HOME || path.join(home, ".codex")), "skills");
  if (agent === "claude") return path.join(path.resolve(env.CLAUDE_CONFIG_DIR || path.join(home, ".claude")), "skills");
  if (agent === "shared") return path.join(path.resolve(env.AGENTS_HOME || path.join(home, ".agents")), "skills");
  return null;
}

function resolveTarget(args, env, home) {
  const explicitTarget = option(args, "--target-dir");
  if (explicitTarget) return path.resolve(explicitTarget);

  const explicitAgent = option(args, "--agent");
  if (explicitAgent) {
    const target = targetFromAgent(explicitAgent, env, home);
    if (!target) throw new InstallerUsageError(`Unsupported agent ${JSON.stringify(explicitAgent)}.`);
    return target;
  }

  const signals = [
    env.CODEX_HOME ? ["codex", env.CODEX_HOME] : null,
    env.AGENTS_HOME ? ["shared", env.AGENTS_HOME] : null,
  ].filter(Boolean);
  if (signals.length > 1) throw new InstallerUsageError("Multiple Agent homes were detected. Choose --agent codex, --agent shared, or --target-dir explicitly.");
  if (signals.length === 1) return path.join(path.resolve(signals[0][1]), "skills");
  return path.join(path.resolve(home, ".agents"), "skills");
}

function verifyInstalled(directory, slugs) {
  const actual = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && slugs.includes(entry.name))
    .map((entry) => entry.name)
    .sort();
  const expected = [...slugs].sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`installation verification failed: ${actual.length}/${expected.length} Skills`);
  for (const slug of expected) {
    if (!existsSync(path.join(directory, slug, "SKILL.md"))) throw new Error(`installation verification failed: ${slug}/SKILL.md is missing`);
  }
}

async function skillSources() {
  const packagedRoot = path.join(root, "package-assets", "skills");
  const canonicalRoot = path.join(root, "packs");
  if (!existsSync(canonicalRoot)) {
    const directories = readdirSync(packagedRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsSync(path.join(packagedRoot, entry.name, "SKILL.md")))
      .map((entry) => path.join(packagedRoot, entry.name));
    return { directories, write: (source, destination) => cpSync(source, destination, { recursive: true }) };
  }

  const { discoverCanonicalSkillDirs, writeInstallableCodexSkill } = await import("../tools/build-skills.mjs");
  return {
    directories: discoverCanonicalSkillDirs(canonicalRoot),
    write: writeInstallableCodexSkill,
  };
}

function isRealSkillDirectory(directory) {
  let stat;
  try { stat = lstatSync(directory); } catch (error) { if (error.code === "ENOENT") return false; throw error; }
  if (!stat.isDirectory() || stat.isSymbolicLink()) return false;
  let marker;
  try { marker = lstatSync(path.join(directory, "SKILL.md")); } catch (error) { if (error.code === "ENOENT") return false; throw error; }
  return marker.isFile() && !marker.isSymbolicLink();
}

export async function install({ preset = "recommended", skill = null, language = "en", target = undefined, prune = false } = {}) {
  if (!target) throw new Error("target is required");
  if (!new Set(["recommended", "full"]).has(preset)) throw new Error(`unsupported preset ${JSON.stringify(preset)}`);
  if (language !== "en" && language !== "zh-CN") {
    throw new InstallerUsageError(`Unsupported language ${JSON.stringify(language)}. Choose en or zh-CN.`);
  }

  const resolvedTarget = path.resolve(target);
  if (resolvedTarget === path.parse(resolvedTarget).root || resolvedTarget === path.resolve(homedir())) {
    throw new Error("refusing to install into a filesystem root or home directory");
  }

  const sources = await skillSources();
  const bySlug = new Map(sources.directories.map((directory) => [path.basename(directory), directory]));
  const slugs = skill ? [skill] : preset === "recommended" ? [...recommendedSkills] : [...bySlug.keys()].sort();
  const missing = slugs.filter((slug) => !bySlug.has(slug));
  if (missing.length) throw new Error(`preset references missing active Skills: ${missing.join(", ")}`);

  const parent = path.dirname(resolvedTarget);
  mkdirSync(parent, { recursive: true });
  const statePaths = installationStatePaths(resolvedTarget);
  const staging = mkdtempSync(path.join(parent, ".repo-doctor-install-"));
  let preserveStaging = false;
  try {
    for (const slug of slugs) {
      sources.write(bySlug.get(slug), path.join(staging, slug));
    }
    verifyInstalled(staging, slugs);
    return withLock(statePaths.root, statePaths.lock, () => {
      const previousState = readInstallationState(resolvedTarget);
      const unchanged = slugs.filter((slug) => {
        const destination = path.join(resolvedTarget, slug);
        return existsSync(destination) && sameTree(path.join(staging, slug), destination);
      });
      const pending = slugs.filter((slug) => !unchanged.includes(slug));
      const conflicts = pending.filter((slug) => {
        try { lstatSync(path.join(resolvedTarget, slug)); return true; } catch (error) { if (error.code === "ENOENT") return false; throw error; }
      });
      const prunable = [];
      const staleLedgerSlugs = [];
      if (prune) {
        const managedEntries = previousState?.entries ?? {};
        if (existsSync(resolvedTarget)) {
          for (const entry of readdirSync(resolvedTarget, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
            const name = entry.name;
            if (bySlug.has(name) || entry.isSymbolicLink() || !entry.isDirectory()) continue;
            if (!legacySkillSet.has(name) && !Object.hasOwn(managedEntries, name)) continue;
            if (!isRealSkillDirectory(path.join(resolvedTarget, name))) continue;
            prunable.push(name);
          }
        }
        for (const slug of Object.keys(managedEntries)) {
          if (!bySlug.has(slug)) staleLedgerSlugs.push(slug);
        }
      }
      mkdirSync(resolvedTarget, { recursive: true });
      const changes = [];
      const backupRoot = path.join(staging, ".backup");
      mkdirSync(backupRoot);
      const prunedBackupRoot = path.join(backupRoot, ".pruned");
      if (prunable.length) mkdirSync(prunedBackupRoot);
      try {
        for (const slug of pending) {
          const change = { destination: path.join(resolvedTarget, slug), backup: path.join(backupRoot, slug), backedUp: false, installed: false };
          changes.push(change);
          if (conflicts.includes(slug)) {
            renameSync(change.destination, change.backup);
            change.backedUp = true;
          }
          renameSync(path.join(staging, slug), change.destination);
          change.installed = true;
        }
        for (const slug of prunable) {
          const change = { destination: path.join(resolvedTarget, slug), backup: path.join(prunedBackupRoot, slug), backedUp: false, installed: false };
          changes.push(change);
          renameSync(change.destination, change.backup);
          change.backedUp = true;
        }
        verifyInstalled(resolvedTarget, slugs);
        recordInstallation(resolvedTarget, {
          slugs, language,
          version: JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version,
          expectedRevision: previousState?.revision ?? 0,
          pruneSlugs: [...new Set([...prunable, ...staleLedgerSlugs])],
        });
      } catch (error) {
        const rollbackErrors = [];
        for (const change of changes.reverse()) {
          try {
            if (change.installed) rmSync(change.destination, { recursive: true, force: true });
            if (change.backedUp) renameSync(change.backup, change.destination);
          } catch (rollbackError) {
            rollbackErrors.push(`${change.destination}: ${rollbackError.message}`);
          }
        }
        if (rollbackErrors.length) {
          preserveStaging = true;
          throw new Error(`${error.message}; rollback incomplete: ${rollbackErrors.join("; ")}. Recovery files preserved at ${backupRoot}`, { cause: error });
        }
        throw new Error(`${error.message}; installation rolled back; previous Skills restored`, { cause: error });
      }
      return { preset: skill ? "individual" : preset, target: resolvedTarget, skills: slugs, installed: pending.length, unchanged: unchanged.length, pruned: prunable, language };
    });
  } finally {
    if (!preserveStaging) rmSync(staging, { recursive: true, force: true });
  }
}

export async function uninstall({ skill = null, all = false, target = undefined } = {}) {
  if (!target) throw new Error("target is required");
  if (Boolean(skill) === Boolean(all)) throw new InstallerUsageError("Choose either --skill SLUG or --all.");
  if (skill && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skill)) {
    throw new InstallerUsageError(`Invalid Skill slug ${JSON.stringify(skill)}.`);
  }

  const resolvedTarget = path.resolve(target);
  if (resolvedTarget === path.parse(resolvedTarget).root || resolvedTarget === path.resolve(homedir())) {
    throw new Error("refusing to uninstall from a filesystem root or home directory");
  }

  const sources = await skillSources();
  const activeSlugs = new Set(sources.directories.map((directory) => path.basename(directory)));
  if (!existsSync(resolvedTarget)) {
    if (skill && !activeSlugs.has(skill) && !legacySkillSet.has(skill)) {
      throw new InstallerUsageError(`Unknown Repo Doctor Skill ${JSON.stringify(skill)}; refusing to remove unmanaged Skills.`);
    }
    return { target: resolvedTarget, removed: [], skipped: [] };
  }

  const statePaths = installationStatePaths(resolvedTarget);
  const staging = mkdtempSync(path.join(path.dirname(resolvedTarget), ".repo-doctor-uninstall-"));
  let preserveStaging = false;
  try {
    return withLock(statePaths.root, statePaths.lock, () => {
      const previousState = readInstallationState(resolvedTarget);
      const managedSlugs = new Set(Object.keys(previousState?.entries ?? {}));
      const knownRepoDoctor = new Set([...activeSlugs, ...legacySkillSet, ...managedSlugs]);
      if (skill && !knownRepoDoctor.has(skill)) {
        throw new InstallerUsageError(`Unknown Repo Doctor Skill ${JSON.stringify(skill)}; refusing to remove unmanaged Skills.`);
      }
      const candidates = skill
        ? [skill]
        : [...new Set([
            ...readdirSync(resolvedTarget).filter((name) => knownRepoDoctor.has(name)),
            ...managedSlugs,
          ])].sort();

      const backupRoot = path.join(staging, ".backup");
      mkdirSync(backupRoot);
      const changes = [];
      const removed = [];
      const skipped = [];
      try {
        for (const slug of candidates) {
          const destination = path.join(resolvedTarget, slug);
          let stat;
          try { stat = lstatSync(destination); } catch (error) { if (error.code === "ENOENT") continue; throw error; }
          if (stat.isSymbolicLink() || !stat.isDirectory() || !isRealSkillDirectory(destination)) {
            skipped.push(slug);
            continue;
          }
          const change = { destination, backup: path.join(backupRoot, slug), backedUp: false };
          changes.push(change);
          renameSync(change.destination, change.backup);
          change.backedUp = true;
          removed.push(slug);
        }
        if (previousState) {
          const ledgerSlugs = candidates.filter((slug) => !skipped.includes(slug));
          removeInstallationEntries(resolvedTarget, { slugs: ledgerSlugs, expectedRevision: previousState.revision });
        }
      } catch (error) {
        const rollbackErrors = [];
        for (const change of changes.reverse()) {
          try {
            if (change.backedUp) renameSync(change.backup, change.destination);
          } catch (rollbackError) {
            rollbackErrors.push(`${change.destination}: ${rollbackError.message}`);
          }
        }
        if (rollbackErrors.length) {
          preserveStaging = true;
          throw new Error(`${error.message}; rollback incomplete: ${rollbackErrors.join("; ")}. Recovery files preserved at ${backupRoot}`, { cause: error });
        }
        throw new Error(`${error.message}; uninstallation rolled back; previous Skills restored`, { cause: error });
      }
      return { target: resolvedTarget, removed, skipped };
    });
  } finally {
    if (!preserveStaging) rmSync(staging, { recursive: true, force: true });
  }
}

export async function runInstallerCli(args = process.argv.slice(2), { env = process.env, home = homedir(), stdout = process.stdout, stderr = process.stderr } = {}) {
  if (args.includes("--help")) {
    stdout.write(`${installerUsage()}\n`);
    return 0;
  }
  try {
    validateArguments(args);
    const preset = option(args, "--preset") ?? "recommended";
    const target = resolveTarget(args, env, home);
    const result = await install({
      preset,
      skill: option(args, "--skill"),
      language: option(args, "--language") ?? "en",
      target,
      prune: args.includes("--prune"),
    });
    const label = { recommended: "Recommended", full: "Full", individual: "Individual" }[result.preset];
    stdout.write([
      "Repo Doctor Skills installed.",
      `Installed: ${result.installed} Skills; unchanged: ${result.unchanged}`,
      ...(result.pruned.length ? [`Pruned: ${result.pruned.length} legacy Skills (${result.pruned.join(", ")})`] : []),
      `Preset: ${label}`,
      `Target: ${result.target}`,
      ...(result.language === "zh-CN" ? ["已安装英文单源规则，完整支持中文触发与中文回复；安装过程离线，无需翻译 API Key。"] : []),
      `Try: $${option(args, "--skill") ?? "debug-and-fix"}`,
      "",
    ].join("\n"));
    return 0;
  } catch (error) {
    stderr.write(`Installation failed: ${error.message}\n`);
    if (error instanceof InstallerUsageError) stderr.write(`\n${installerUsage()}\n`);
    return error.exitCode ?? 1;
  }
}

export async function runUninstallerCli(args = process.argv.slice(2), { env = process.env, home = homedir(), stdout = process.stdout, stderr = process.stderr } = {}) {
  if (args.includes("--help")) {
    stdout.write(`${uninstallerUsage()}\n`);
    return 0;
  }
  try {
    validateUninstallArguments(args);
    const target = resolveTarget(args, env, home);
    const result = await uninstall({ skill: option(args, "--skill"), all: args.includes("--all"), target });
    stdout.write([
      "Repo Doctor Skills uninstalled.",
      `Removed: ${result.removed.length} Skills${result.removed.length ? ` (${result.removed.join(", ")})` : ""}`,
      ...(result.skipped.length ? [`Skipped: ${result.skipped.length} (${result.skipped.join(", ")})`] : []),
      `Target: ${result.target}`,
      "",
    ].join("\n"));
    return 0;
  } catch (error) {
    stderr.write(`Uninstallation failed: ${error.message}\n`);
    if (error instanceof InstallerUsageError) stderr.write(`\n${uninstallerUsage()}\n`);
    return error.exitCode ?? 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runInstallerCli();
}
