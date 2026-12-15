import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderClaudeSkill } from "../src/claude-skill.mjs";
import { copyDirectoryContents } from "./deterministic-files.mjs";
import {
  discoverActivePackSkills,
  discoverPackRoots,
  executionContract,
  permissionContract,
  copyPackReferences,
  localizedDescription,
  renderInstallableSkill,
  readSkillMetadata,
} from "./sync-pack-plugin.mjs";
import { parseYamlSubset } from "./validate-yaml-schemas.mjs";

const root = process.cwd();
const packsDir = path.join(root, "packs");
const distDir = path.join(root, "dist");
const skillsCompatibilityDir = path.join(root, "skills");
export const buildTargets = Object.freeze([
  "generic-en",
  "codex-en",
  "claude-code-en",
  "cursor-en",
  "qwen-en",
  "kimi-en",
]);

function copySkillReferences(skillDir, destination) {
  copyDirectoryContents(path.join(skillDir, "references"), destination, (name) => !name.endsWith(".zh-CN.md"));
}

function copyFlatResources(skillDir, outDir) {
  const skillName = path.basename(skillDir);
  copyPackReferences(skillDir, path.join(outDir, "references"), path.join(outDir, "references", skillName));
  copySkillReferences(skillDir, path.join(outDir, "references", skillName));
  copyDirectoryContents(path.join(skillDir, "assets"), path.join(outDir, "assets", skillName));
  copyDirectoryContents(path.join(skillDir, "scripts"), path.join(outDir, "scripts", skillName));
}

function renderSkill(skillDir, target) {
  const yaml = readFileSync(path.join(skillDir, "skill.yaml"), "utf8");
  const metadata = readSkillMetadata(skillDir);
  const skillName = path.basename(skillDir);
  const { name: { en: name }, id, visibility } = metadata;
  const description = target.startsWith("claude-code") || target.startsWith("cursor") || target.startsWith("qwen") || target.startsWith("kimi")
    ? localizedDescription(metadata)
    : metadata.description.en;
  let instructions = readFileSync(path.join(skillDir, "instructions.en.md"), "utf8")
    .replaceAll("../../references/", "__PACK_REFERENCE__");
  if (target.startsWith("claude-code")) {
    instructions = instructions.replaceAll("__PACK_REFERENCE__", "references/");
  } else {
    instructions = instructions
      .replaceAll(/\b(references|assets|scripts)\/(?=[\w-])/g, `$1/${skillName}/`)
      .replaceAll("__PACK_REFERENCE__", "references/");
  }
  instructions = instructions.replaceAll("../../workflows.yaml", target.startsWith("claude-code")
    ? "references/workflows.yaml" : `references/${skillName}/workflows.yaml`);
  {
    const hasExecutionModes = existsSync(path.join(path.dirname(path.dirname(skillDir)), "references", "execution-modes.en.md"));
    const contract = executionContract(metadata.execution, { hasExecutionModes }).replaceAll('references/workflows.yaml',
      target.startsWith('claude-code') ? 'references/workflows.yaml' : `references/${skillName}/workflows.yaml`);
    instructions = `${contract}\n\n${instructions}`;
  }
  instructions = `${permissionContract(metadata.permissions)}\n\n${instructions}`;
  const output = readFileSync(path.join(skillDir, "output.en.md"), "utf8");

  if (target.startsWith("cursor")) {
    return `---\ndescription: ${JSON.stringify(description)}\nalwaysApply: false\n---\n\n${instructions}\n\n${output}\n`;
  }

  if (target.startsWith("claude-code")) {
    const document = `---\nname: ${skillName}\ndescription: ${JSON.stringify(description)}\n---\n\n${instructions}\n\n${output}\n`;
    return renderClaudeSkill(document, metadata.execution?.allow_implicit_invocation);
  }

  if (target.startsWith("codex")) {
    return `# ${name}\n\nID: ${id}\nVisibility: ${visibility}\n\n${description}\n\n${instructions}\n\n${output}\n`;
  }

  return `# ${name}\n\n- ID: ${id}\n- Visibility: ${visibility}\n\n${description}\n\n${instructions}\n\n${output}\n`;
}

export const renderCodexSkill = renderInstallableSkill;

export function renderCodexInterface(skillDir) {
  const metadata = parseYamlSubset(readFileSync(path.join(skillDir, "skill.yaml"), "utf8"));
  if (!metadata.execution) return null;
  const skillName = path.basename(skillDir);
  const ui = metadata.interface;
  return [
    "interface:",
    `  display_name: ${JSON.stringify(ui?.display_name ?? metadata.name.en)}`,
    `  short_description: ${JSON.stringify(ui?.short_description ?? metadata.name.en)}`,
    `  default_prompt: ${JSON.stringify(ui?.default_prompt ?? `Use $${skillName} for this task.`)}`,
    "policy:",
    `  allow_implicit_invocation: ${metadata.execution.allow_implicit_invocation}`,
    "",
  ].join("\n");
}

export function discoverCanonicalSkillDirs(directory = packsDir) {
  return discoverPackRoots(directory).flatMap((packRoot) =>
    discoverActivePackSkills(packRoot).map((slug) => path.join(packRoot, "skills", slug)),
  );
}

export function writeInstallableCodexSkill(skillDir, skillOutDir) {
  mkdirSync(skillOutDir, { recursive: true });
  writeFileSync(path.join(skillOutDir, "SKILL.md"), renderCodexSkill(skillDir));
  const codexInterface = renderCodexInterface(skillDir);
  if (codexInterface) {
    const agentsDir = path.join(skillOutDir, "agents");
    mkdirSync(agentsDir, { recursive: true });
    writeFileSync(path.join(agentsDir, "openai.yaml"), codexInterface);
  }
  copyPackReferences(skillDir, path.join(skillOutDir, "references"));
  copySkillReferences(skillDir, path.join(skillOutDir, "references"));
  copyDirectoryContents(path.join(skillDir, "assets"), path.join(skillOutDir, "assets"));
  copyDirectoryContents(path.join(skillDir, "scripts"), path.join(skillOutDir, "scripts"));
}

export function buildSkillsCompatibilityOutput(directory = skillsCompatibilityDir) {
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
  const skillDirs = discoverCanonicalSkillDirs(packsDir);
  for (const skillDir of skillDirs) {
    writeInstallableCodexSkill(skillDir, path.join(directory, path.basename(skillDir)));
  }
  console.log(`Built skills.sh compatibility output with ${skillDirs.length} skills.`);
  return skillDirs;
}

function buildTarget(target) {
  const outDir = path.join(distDir, target);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const workflowRegistry = path.join(packsDir, "engineering", "repo-doctor", "workflows.yaml");
  if (existsSync(workflowRegistry)) copyFileSync(workflowRegistry, path.join(outDir, "workflows.yaml"));

  const skillDirs = discoverCanonicalSkillDirs(packsDir);

  if (target.startsWith("claude-code")) {
    for (const skillDir of skillDirs) {
      const skillName = path.basename(skillDir);
      const skillOutDir = path.join(outDir, ".claude", "skills", skillName);
      mkdirSync(skillOutDir, { recursive: true });
      writeFileSync(path.join(skillOutDir, "SKILL.md"), renderSkill(skillDir, target));
      copyPackReferences(skillDir, path.join(skillOutDir, "references"));
      copySkillReferences(skillDir, path.join(skillOutDir, "references"));
      copyDirectoryContents(path.join(skillDir, "assets"), path.join(skillOutDir, "assets"));
      copyDirectoryContents(path.join(skillDir, "scripts"), path.join(skillOutDir, "scripts"));
    }
  } else if (target.startsWith("cursor")) {
    const rulesDir = path.join(outDir, ".cursor", "rules");
    mkdirSync(rulesDir, { recursive: true });
    for (const skillDir of skillDirs) {
      const skillName = path.basename(skillDir);
      writeFileSync(path.join(rulesDir, `${skillName}.mdc`), renderSkill(skillDir, target));
      copyFlatResources(skillDir, rulesDir);
    }
  } else if (target.startsWith("codex")) {
    const sections = skillDirs.map((skillDir) => renderSkill(skillDir, target));
    writeFileSync(
      path.join(outDir, "AGENTS.md"),
      `# Generated Codex Skills\n\nThis file was generated from canonical skills under packs/.\n\n${sections.join("\n\n---\n\n")}`
    );
    for (const skillDir of skillDirs) {
      const skillName = path.basename(skillDir);
      const skillOutDir = path.join(outDir, "skills", skillName);
      writeInstallableCodexSkill(skillDir, skillOutDir);
      copyFlatResources(skillDir, outDir);
    }
  } else {
    for (const skillDir of skillDirs) {
      const outName = `${path.basename(skillDir)}.md`;
      writeFileSync(path.join(outDir, outName), renderSkill(skillDir, target));
      copyFlatResources(skillDir, outDir);
    }
  }

  writeFileSync(
    path.join(outDir, "README.md"),
    `# ${target}\n\nGenerated from canonical skills under packs/.\n\n- Generic, Qwen, and Kimi targets contain copyable Markdown prompts.\n- Codex targets contain AGENTS.md plus installable skills/<skill-name>/SKILL.md packages.\n- Claude Code targets contain .claude/skills/<skill-name>/SKILL.md.\n- Cursor targets contain .cursor/rules/<skill-name>.mdc.\n\nGenerated resources are copied beside the platform prompts when applicable.\n`
  );
  console.log(`Built ${target} with ${skillDirs.length} skills.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== "--target" || !buildTargets.includes(args[1]))) {
    console.error(`Choose an English build target with --target: ${buildTargets.join(", ")}.`);
    process.exitCode = 2;
  } else {
    for (const target of args.length ? [args[1]] : buildTargets) buildTarget(target);
    buildSkillsCompatibilityOutput();
  }
}
