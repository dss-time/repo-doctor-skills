import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

// Optional maintainer-only adapter. Supply a reviewed local phrase dictionary;
// neither this module nor the installer performs network requests.
export function offlineSkillTranslator(dictionary) {
  return async texts => texts.map(text => {
    if (!Object.hasOwn(dictionary, text)) throw new Error("Missing offline translation segment");
    return dictionary[text];
  });
}

// Syntax and code remain unchanged. Only the prose between tokens is translated.
const literal = /(`+[^`]*`+|\]\([^\r\n)]*\)|<[^<>\r\n]+>|https?:\/\/[^\s<>)]*|\$[a-z][a-z0-9-]*|--[a-z][a-z0-9-]*|(?:\.\.\/)*(?:references|assets|scripts)\/[a-z0-9_.\/-]+|\b[a-z0-9]+(?:-[a-z0-9]+){2,}\b|\*+|_+|[\[\]|])/gi;
const linePrefix = /^(?:[ \t]*(?:>\s*|#+\s+|(?:[-*+] |\d+[.)] )(?:\[[ xX]\]\s+)?))+/;
const permissionLabels = { Read: "读取", Write: "写入", Shell: "Shell", Network: "联网", Destructive: "破坏性操作" };
const permissionValue = "(authorized-scope only|prohibited)";
const permissionLine = new RegExp(
  "^" + Object.keys(permissionLabels).map(label => label + ": " + permissionValue).join(" \\| ") + "\\.$",
);

function prose(text, add) {
  return text.split(literal).map((part, index) => {
    if (index % 2 || !/[a-z]{2}/i.test(part)) return part;
    const text = part.trim();
    const start = part.indexOf(text);
    return [part.slice(0, start), add(text), part.slice(start + text.length)];
  }).flat();
}

function markdown(text, add) {
  let fence = null;
  return text.split(/(\r?\n)/).flatMap((line, index) => {
    if (index % 2) return line;
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
      return line;
    }
    if (fence || /^(?: {4}|\t)|^\s*(?:\[[^\]]+\]:|<!--)/.test(line)) return line;
    const permissions = line.match(permissionLine);
    if (permissions) {
      return Object.values(permissionLabels).map((label, index) =>
        `${label}：${permissions[index + 1] === "prohibited" ? "禁止" : "仅限已授权范围"}`,
      ).join(" | ") + "。";
    }
    const prefix = line.match(linePrefix)?.[0] ?? "";
    return [prefix, ...prose(line.slice(prefix.length), add)];
  });
}

function documentPieces(filename, text, add) {
  if (path.basename(filename) === "openai.yaml") {
    return text.split(/(\r?\n)/).flatMap(line => {
      const field = line.match(/^(\s+(?:display_name|short_description|default_prompt): )(.+)$/);
      return field ? [field[1], { yaml: prose(JSON.parse(field[2]), add) }] : line;
    });
  }
  if (path.basename(filename) === "SKILL.md") {
    const document = text.match(/^(---\r?\nname: [a-z0-9-]+\r?\ndescription: )([^\r\n]+)(\r?\n---\r?\n)([\s\S]*)$/);
    if (!document) throw new Error("Invalid English Skill frontmatter.");
    return [document[1], { yaml: prose(JSON.parse(document[2]), add) }, document[3], ...markdown(document[4], add)];
  }
  return markdown(text, add);
}

function translationFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, "en")).flatMap(entry => {
    const filename = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error("A Skill translation source contains a symbolic link.");
    if (entry.isDirectory()) return translationFiles(filename);
    return entry.isFile() && (entry.name.endsWith(".md") || entry.name === "openai.yaml") ? [filename] : [];
  });
}

export async function translateInstalledSkills(staging, translate) {
  const segments = new Map();
  const add = (text) => {
    if (!segments.has(text)) segments.set(text, segments.size);
    return segments.get(text);
  };
  const documents = translationFiles(staging).map(filename => ({
    filename,
    pieces: documentPieces(filename, readFileSync(filename, "utf8"), add),
  }));
  const translated = await translate([...segments.keys()]);
  if (!Array.isArray(translated) || translated.length !== segments.size
      || translated.some(text => typeof text !== "string" || !text.trim() || /[\x00-\x1f\x7f]/.test(text))) {
    throw new Error("The translator returned invalid or incomplete Skill text.");
  }
  const render = (pieces) => pieces.map(part => {
    if (typeof part === "string") return part;
    if (typeof part === "object") return JSON.stringify(render(part.yaml));
    // Translated prose cannot introduce Markdown link, code, or table syntax.
    return translated[part].trim().replace(/[\\`*_\[\]<>|#]/g, "\\$&").replace(/^([+-])(?=\s)/, "\\$1");
  }).join("");
  const localized = documents.map(({ filename, pieces }) => ({ filename, text: render(pieces) }));
  for (const { filename, text } of localized) {
    if (path.basename(filename) === "SKILL.md" && !/\p{Script=Han}/u.test(text)) {
      throw new Error("The translator did not produce Chinese Skill text.");
    }
  }
  for (const { filename, text } of localized) writeFileSync(filename, text);
}

// Explicit release-time command; operate on a disposable copy, never canonical sources.
if (process.argv[1] && path.resolve(process.argv[1]) === (await import('node:url')).fileURLToPath(import.meta.url)) {
  const [directory, dictionary, ...extra] = process.argv.slice(2);
  if (!directory || !dictionary || extra.length) throw new Error('Usage: node scripts/translate-skills.mjs STAGING_DIRECTORY DICTIONARY.json');
  await translateInstalledSkills(directory, offlineSkillTranslator(JSON.parse(readFileSync(dictionary, 'utf8'))));
}
