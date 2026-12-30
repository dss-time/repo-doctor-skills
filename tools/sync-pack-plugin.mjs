import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  compareNames,
  copyDirectoryContents,
  sortedDirectoryEntries,
} from "./deterministic-files.mjs";
import { parseYaml, parseYamlSubset } from "./validate-yaml-schemas.mjs";
import { yamlString } from "./shared-utils.mjs";

export function readSkillMetadata(skillDir) {
  return parseYaml(readFileSync(path.join(skillDir, "skill.yaml"), "utf8"));
}

const activeSkillStatuses = new Set(["draft", "beta", "stable"]);
const knownSkillStatuses = new Set([...activeSkillStatuses, "deprecated"]);
export const changeGuardModules = Object.freeze([
  "change-guard-cli.mjs", "guard-verification.mjs", "change-guard.mjs", "credential-findings.mjs", "local-state-files.mjs",
  "project-state.mjs", "state-cli-options.mjs", "workspace-runtime.mjs",
]);

export function permissionContract(permissions) {
  const summary = [
    ["read_files", "Read"],
    ["write_files", "Write"],
    ["run_shell_commands", "Shell"],
    ["access_network", "Network"],
    ["destructive_actions_allowed", "Destructive"],
  ].map(([key, label]) => `${label}: ${permissions?.[key] === true ? "authorized-scope only" : "prohibited"}`);
  return [
    "## Permissions",
    "",
    `${summary.join(" | ")}.`,
    "These limits do not grant authorization. Follow the user's scope and the stricter Skill instructions, including all conditions on temporary artifact exceptions.",
  ].join("\n");
}

export const replyLanguageRule = "Always reply, ask clarifying questions, and write human-facing summaries in the user's language (e.g., Simplified Chinese when the user writes in Chinese), while keeping code, file paths, identifiers, and CLI commands exact.";

export function renderInstallableSkill(skillDir) {
  const metadata = readSkillMetadata(skillDir);
  const packRoot = path.dirname(path.dirname(skillDir));
  const hasExecutionModes = existsSync(path.join(packRoot, "references", "execution-modes.en.md"));
  const instructions = readFileSync(path.join(skillDir, "instructions.en.md"), "utf8").trim()
    .replaceAll("../../references/", "references/").replaceAll("../../workflows.yaml", "references/workflows.yaml");
  const output = readFileSync(path.join(skillDir, "output.en.md"), "utf8").trim();
  return `---\nname: ${path.basename(skillDir)}\ndescription: ${JSON.stringify(localizedDescription(metadata))}\n---\n\n${permissionContract(metadata.permissions)}\n\n${executionContract(metadata.execution, { hasExecutionModes })}\n\n${instructions}\n\n${output}\n`;
}

export function executionContract(execution, { hasExecutionModes = true } = {}) {
  if (!execution) return "## Execution Contract\n\n" + replyLanguageRule;
  const defaultMode = execution.default_mode;
  const implicit = execution.allow_implicit_invocation;
  return [
    "## Execution Contract",
    "",
    `Mode: \`${defaultMode}\` (${implicit ? "bounded implicit invocation allowed" : "explicit invocation only"}). Stay within this Skill's scope and pause for new material decisions or authorization.`,
    "For a human-only blocker, give the location, action, success signal and resume step. Never ask for secret values or assume completion.",
    replyLanguageRule,
    hasExecutionModes
      ? "Use `audit` for high-risk work. Read `references/execution-modes.en.md` when mode selection is unclear."
      : "Use `audit` for high-risk work.",
  ].join("\n");
}

export function localizedDescription(metadata) {
  const english = metadata.description?.en ?? "";
  const chinese = metadata.summary?.["zh-CN"];
  const hints = [chinese, ...(metadata.triggers?.["zh-CN"] ?? [])].filter(Boolean);
  return hints.length ? `${english} 中文触发：${hints.join("；")}` : english;
}

// Ship only referenced Pack resources; each installed Skill remains self-contained.
export function copyPackReferences(skillDir, destination, workflowDestination = destination) {
  const packRoot = path.dirname(path.dirname(skillDir));
  const metadata = readSkillMetadata(skillDir);
  const instructions = [
    readFileSync(path.join(skillDir, "instructions.en.md"), "utf8"),
    readFileSync(path.join(skillDir, "output.en.md"), "utf8"),
    executionContract(metadata.execution),
  ].join("\n");
  const references = path.join(packRoot, "references");
  if (existsSync(references)) {
    for (const entry of sortedDirectoryEntries(references)) {
      if (!entry.isFile() || !instructions.includes(`references/${entry.name}`)) continue;
      mkdirSync(destination, { recursive: true });
      copyFileSync(path.join(references, entry.name), path.join(destination, entry.name));
    }
  }
  if (instructions.includes("references/change-guard-entry.mjs")) {
    const runtime = path.join(destination, "change-guard-runtime");
    mkdirSync(runtime, { recursive: true });
    for (const filename of changeGuardModules) {
      const source = readFileSync(new URL("../src/" + filename, import.meta.url), "utf8");
      // Standalone Skills retain their existing flat runtime layout. Development
      // fallback modules live beside that runtime, not in the source repo's tools/.
      const bundled = filename === "workspace-runtime.mjs"
        ? source.replaceAll('"../tools/', '"./') : source;
      writeFileSync(path.join(runtime, filename), bundled);
    }
  }
  if (instructions.includes("../../workflows.yaml") || instructions.includes("references/workflows.yaml")) {
    mkdirSync(workflowDestination, { recursive: true });
    copyFileSync(path.join(packRoot, "workflows.yaml"), path.join(workflowDestination, "workflows.yaml"));
  }
}

export function discoverActivePackSkills(packRoot) {
  const packPath = path.join(packRoot, "pack.yaml");
  const pack = parseYamlSubset(readFileSync(packPath, "utf8"));
  if (!Array.isArray(pack.skills)) throw new Error(`${packPath}: skills must be a sequence`);
  if (new Set(pack.skills).size !== pack.skills.length) throw new Error(`${packPath}: skills must not contain duplicates`);

  const packSkills = path.join(packRoot, "skills");
  const actual = sortedDirectoryEntries(packSkills)
    .filter((entry) => entry.isDirectory() && existsSync(path.join(packSkills, entry.name, "skill.yaml")))
    .map((entry) => entry.name)
    .sort(compareNames);
  const metadata = new Map();

  for (const slug of actual) {
    const skillPath = path.join(packSkills, slug, "skill.yaml");
    const skill = parseYamlSubset(readFileSync(skillPath, "utf8"));
    if (!knownSkillStatuses.has(skill.status)) throw new Error(`${skillPath}: unsupported status ${skill.status}`);
    metadata.set(slug, skill);
  }
  for (const slug of pack.skills) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`${packPath}: invalid skill slug ${slug}`);
    if (!metadata.has(slug)) throw new Error(`${packPath}: lists missing canonical skill ${slug}`);
  }

  const activeActual = actual.filter((slug) => activeSkillStatuses.has(metadata.get(slug).status));
  const activeListed = pack.skills.filter((slug) => activeSkillStatuses.has(metadata.get(slug).status));
  const unlistedActive = activeActual.filter((slug) => !activeListed.includes(slug));
  if (unlistedActive.length > 0) {
    throw new Error(`${packPath}: does not list active canonical skill(s): ${unlistedActive.join(", ")}`);
  }
  return activeListed;
}

export function discoverPackRoots(directory, roots = []) {
  if (!existsSync(directory)) return roots;
  for (const entry of sortedDirectoryEntries(directory)) {
    if (!entry.isDirectory() || entry.name === "_template") continue;
    const candidate = path.join(directory, entry.name);
    if (existsSync(path.join(candidate, "pack.yaml"))) roots.push(candidate);
    else discoverPackRoots(candidate, roots);
  }
  return roots;
}

export function syncPackPlugin({ packRoot, pluginRoot, skills = undefined, interfaces = undefined, prune = false, rebuild = false, log = true }) {
  mkdirSync(pluginRoot, { recursive: true });
  const packMetadata = parseYamlSubset(readFileSync(path.join(packRoot, "pack.yaml"), "utf8"));
  const pluginManifestPath = path.join(pluginRoot, ".codex-plugin", "plugin.json");
  if (existsSync(pluginManifestPath)) {
    const pluginManifest = JSON.parse(readFileSync(pluginManifestPath, "utf8"));
    pluginManifest.version = packMetadata.version;
    writeFileSync(pluginManifestPath, `${JSON.stringify(pluginManifest, null, 2)}\n`);
  }
  const workflowSource = path.join(packRoot, "workflows.yaml");
  const workflowDestination = path.join(pluginRoot, "workflows.yaml");
  if (existsSync(workflowSource)) copyFileSync(workflowSource, workflowDestination);
  else rmSync(workflowDestination, { force: true });

  const packSkills = path.join(packRoot, "skills");
  const pluginSkills = path.join(pluginRoot, "skills");
  const orderedSkills = skills ?? discoverActivePackSkills(packRoot);
  const expected = new Set(orderedSkills);
  const plans = orderedSkills.map((slug) => {
    const source = path.join(packSkills, slug);
    const metadata = readSkillMetadata(source);
    const resolvedInterface = interfaces?.[slug] ?? (metadata.interface
      ? {
          displayName: metadata.interface.display_name,
          shortDescription: metadata.interface.short_description,
          defaultPrompt: metadata.interface.default_prompt,
        }
      : null);
    if (!resolvedInterface) throw new Error(`Missing plugin interface metadata for ${slug}`);
    const normalizeReferences = (content) => content.replaceAll("../../references/", "references/").replaceAll("../../workflows.yaml", "references/workflows.yaml");
    return {
      slug,
      source,
      interface: resolvedInterface,
      execution: metadata.execution,
      permissions: metadata.permissions,
      allowImplicitInvocation: metadata.execution?.allow_implicit_invocation,
      nameEn: metadata.name.en,
      descriptionEn: localizedDescription(metadata),
      instructionsEn: normalizeReferences(readFileSync(path.join(source, "instructions.en.md"), "utf8").trim()),
      outputEn: readFileSync(path.join(source, "output.en.md"), "utf8").trim(),
    };
  });
  mkdirSync(pluginSkills, { recursive: true });
  if (prune) {
    for (const entry of sortedDirectoryEntries(pluginSkills)) {
      if (entry.isDirectory() && !expected.has(entry.name)) {
        rmSync(path.join(pluginSkills, entry.name), { recursive: true, force: true });
      }
    }
  }

  for (const plan of plans) {
    const {
      slug,
      source,
      interface: pluginInterface,
      execution,
      permissions,
      allowImplicitInvocation,
      nameEn,
      descriptionEn,
      instructionsEn,
      outputEn,
    } = plan;
    const destination = path.join(pluginSkills, slug);
    const agents = path.join(destination, "agents");
    if (rebuild) rmSync(destination, { recursive: true, force: true });
    mkdirSync(agents, { recursive: true });

    writeFileSync(
      path.join(destination, "SKILL.md"),
      renderInstallableSkill(source),
    );
    writeFileSync(
      path.join(agents, "openai.yaml"),
      [
        "interface:",
        `  display_name: ${yamlString(pluginInterface.displayName ?? nameEn)}`,
        `  short_description: ${yamlString(pluginInterface.shortDescription)}`,
        `  default_prompt: ${yamlString(pluginInterface.defaultPrompt)}`,
        ...(typeof allowImplicitInvocation === "boolean"
          ? [
              "policy:",
              `  allow_implicit_invocation: ${allowImplicitInvocation}`,
            ]
          : []),
        "",
      ].join("\n"),
    );

    for (const resourceName of ["references", "assets", "scripts"]) {
      const destinationResource = path.join(destination, resourceName);
      rmSync(destinationResource, { recursive: true, force: true });
      if (resourceName === "references") copyPackReferences(source, destinationResource);
      else copyDirectoryContents(path.join(packRoot, resourceName), destinationResource);
      copyDirectoryContents(
        path.join(source, resourceName),
        destinationResource,
        resourceName === "references" ? (name) => !name.endsWith(".zh-CN.md") : undefined,
      );
    }
    if (log) console.log(`Synced ${path.relative(process.cwd(), destination)}`);
  }
  return orderedSkills;
}
