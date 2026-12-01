import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  compareNames,
  copyDirectoryContents,
  toPosixPath,
  walkFiles,
} from "./deterministic-files.mjs";
import { discoverActivePackSkills } from "./sync-pack-plugin.mjs";
import { parseYamlSubset } from "./validate-yaml-schemas.mjs";
import { syncRepoDoctorPlugin } from "./sync-repo-doctor-plugin.mjs";

const root = process.cwd();
const outputRoot = path.join(root, "dist", "chatgpt-skills");
const pluginBuilds = [
  {
    packRoot: path.join(root, "packs", "engineering", "repo-doctor"),
    sourceRoot: path.join(root, "plugins", "repo-doctor", "skills"),
    publishPrefix: "rd",
    displayPrefix: "RD",
  },
  {
    packRoot: path.join(root, "packs", "productivity", "productivity-toolkit"),
    sourceRoot: path.join(root, "plugins", "productivity-toolkit", "skills"),
    publishPrefix: "pt",
    displayPrefix: "PT",
  },
  {
    packRoot: path.join(root, "packs", "engineering", "skill-maintainer"),
    sourceRoot: path.join(root, "plugins", "skill-maintainer", "skills"),
    publishPrefix: "sm",
    displayPrefix: "SM",
  },
];
const reproducibleTimestamp = new Date("2000-01-01T00:00:00Z");

function yamlString(value) {
  return JSON.stringify(value);
}

function titleCase(slug) {
  return slug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function interfaceFor(source, slug) {
  const content = readFileSync(source, "utf8");
  const uiPath = path.join(path.dirname(source), "agents", "openai.yaml");
  const ui = existsSync(uiPath) ? parseYamlSubset(readFileSync(uiPath, "utf8")) : {};
  const heading = content.match(/^#\s+(.+)$/m)?.[1] ?? titleCase(slug);
  return {
    displayName: ui.interface?.display_name ?? heading,
    shortDescription: ui.interface?.short_description ?? heading,
    defaultPrompt: ui.interface?.default_prompt ?? `Use $${slug} for this task.`,
    allowImplicitInvocation: ui.policy?.allow_implicit_invocation,
  };
}

export function splitSkillDocument(content) {
  const bomLength = content.startsWith("\uFEFF") ? 1 : 0;
  const openingLineEnd = content.indexOf("\n", bomLength);
  if (openingLineEnd === -1 || content.slice(bomLength, openingLineEnd).replace(/\r$/, "") !== "---") {
    throw new Error("SKILL.md must start with YAML frontmatter");
  }

  let closingStart = -1;
  let closingEnd = -1;
  let cursor = openingLineEnd + 1;
  while (cursor <= content.length) {
    const newline = content.indexOf("\n", cursor);
    const lineEnd = newline === -1 ? content.length : newline;
    if (content.slice(cursor, lineEnd).replace(/\r$/, "") === "---") {
      closingStart = cursor;
      closingEnd = newline === -1 ? content.length : newline + 1;
      break;
    }
    if (newline === -1) break;
    cursor = newline + 1;
  }
  if (closingStart === -1) throw new Error("SKILL.md frontmatter is not closed");

  const frontmatter = content.slice(openingLineEnd + 1, closingStart);
  const fields = new Map();
  const starts = [];
  cursor = 0;
  while (cursor < frontmatter.length) {
    const newline = frontmatter.indexOf("\n", cursor);
    const lineEnd = newline === -1 ? frontmatter.length : newline;
    const line = frontmatter.slice(cursor, lineEnd).replace(/\r$/, "");
    const match = line.match(/^([A-Za-z0-9_-]+):/);
    if (match) {
      if (fields.has(match[1])) throw new Error(`duplicate frontmatter field: ${match[1]}`);
      const field = { key: match[1], start: cursor, end: frontmatter.length };
      fields.set(match[1], field);
      starts.push(field);
    }
    if (newline === -1) break;
    cursor = newline + 1;
  }
  for (let index = 0; index < starts.length - 1; index += 1) {
    starts[index].end = starts[index + 1].start;
  }

  return {
    opening: content.slice(0, openingLineEnd + 1),
    frontmatter,
    closing: content.slice(closingStart, closingEnd),
    body: content.slice(closingEnd),
    fields,
  };
}

export function frontmatterFieldSource(content, key) {
  const document = typeof content === "string" ? splitSkillDocument(content) : content;
  const field = document.fields.get(key);
  return field ? document.frontmatter.slice(field.start, field.end) : "";
}

export function renderSkillContent(content, slug) {
  const document = splitSkillDocument(content);
  const nameField = document.fields.get("name");
  if (!nameField) throw new Error("SKILL.md frontmatter is missing name");
  const newline = document.frontmatter.indexOf("\n", nameField.start);
  const lineEnd = newline === -1 ? document.frontmatter.length : newline;
  const terminatorStart = document.frontmatter[lineEnd - 1] === "\r" ? lineEnd - 1 : lineEnd;
  const frontmatter = [
    document.frontmatter.slice(0, nameField.start),
    `name: ${slug}`,
    document.frontmatter.slice(terminatorStart),
  ].join("");
  return `${document.opening}${frontmatter}${document.closing}${document.body}`;
}

export function renderSkill(source, slug) {
  return renderSkillContent(readFileSync(source, "utf8"), slug);
}

export function renderInterface(config, publishedSlug, displayPrefix) {
  const defaultPrompt = config.defaultPrompt.replace(
    /\$[a-z0-9-]+/,
    `$${publishedSlug}`,
  );
  return [
    "interface:",
    `  display_name: ${yamlString(`${displayPrefix} · ${config.displayName}`)}`,
    `  short_description: ${yamlString(config.shortDescription)}`,
    `  default_prompt: ${yamlString(defaultPrompt)}`,
    ...(typeof config.allowImplicitInvocation === "boolean"
      ? [
          "policy:",
          `  allow_implicit_invocation: ${config.allowImplicitInvocation}`,
        ]
      : []),
    "",
  ].join("\n");
}

export function collectFiles(dir) {
  if (!existsSync(dir)) return [];
  return walkFiles(dir)
    .map((file) => toPosixPath(path.relative(dir, file)))
    .sort(compareNames);
}

export function orderedArchiveEntries(skillRoot) {
  return walkFiles(skillRoot)
    .map((file) => toPosixPath(path.relative(skillRoot, file)))
    .sort(compareNames);
}

export function buildChatGptSkills() {
  syncRepoDoctorPlugin({ root });
  rmSync(outputRoot, { recursive: true, force: true });
  mkdirSync(outputRoot, { recursive: true });

  for (const { packRoot, sourceRoot, publishPrefix, displayPrefix } of pluginBuilds) {
    for (const slug of discoverActivePackSkills(packRoot)) {
      const source = path.join(sourceRoot, slug, "SKILL.md");
      const config = interfaceFor(source, slug);
      const publishedSlug = `${publishPrefix}-${slug}`;

      const skillRoot = path.join(outputRoot, publishedSlug);
      const agentsRoot = path.join(skillRoot, "agents");
      mkdirSync(agentsRoot, { recursive: true });
      writeFileSync(
        path.join(skillRoot, "SKILL.md"),
        renderSkill(source, publishedSlug),
      );
      writeFileSync(
        path.join(agentsRoot, "openai.yaml"),
        renderInterface(config, publishedSlug, displayPrefix),
      );
      utimesSync(path.join(skillRoot, "SKILL.md"), reproducibleTimestamp, reproducibleTimestamp);
      utimesSync(path.join(agentsRoot, "openai.yaml"), reproducibleTimestamp, reproducibleTimestamp);

      for (const resourceName of ["references", "assets", "scripts"]) {
        const sourceResource = path.join(sourceRoot, slug, resourceName);
        if (!existsSync(sourceResource)) continue;
        const destinationResource = path.join(skillRoot, resourceName);
        copyDirectoryContents(sourceResource, destinationResource);
        for (const relativeFile of collectFiles(destinationResource)) {
          utimesSync(
            path.join(destinationResource, ...relativeFile.split("/")),
            reproducibleTimestamp,
            reproducibleTimestamp,
          );
        }
      }

      const archive = path.join(outputRoot, `${publishedSlug}.zip`);
      const archiveEntries = orderedArchiveEntries(skillRoot);
      execFileSync("zip", ["-q", "-X", archive, ...archiveEntries], {
        cwd: skillRoot,
      });
      console.log(`Built ${path.relative(root, archive)}`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildChatGptSkills();
}
