// Live, scoped hints. Never import project configuration or return source snippets.
import { lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { readJson, safePath } from "./local-state-files.mjs";
import { conventionFiles, validateGuardPaths } from "./project-state.mjs";

const configs = ["AGENTS.md", "CLAUDE.md", "CONTRIBUTING.md", ...conventionFiles];
const stackNames = ["@angular/core", "antd", "eslint", "jest", "next", "prettier", "react", "svelte", "typescript", "vite", "vitest", "vue"];
const folders = ["src", "src/api", "src/components", "src/pages", "src/services", "src/hooks", "src/routes", "src/utils", "lib", "test", "tests", "__tests__"];
const lockfiles = { npm: ["package-lock.json", "npm-shrinkwrap.json"], pnpm: ["pnpm-lock.yaml"], yarn: ["yarn.lock"], bun: ["bun.lock", "bun.lockb"] };

function stat(root, relative) {
  try { return lstatSync(safePath(root, relative)); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

function managerFor(root, directories, manifestDir, info) {
  for (const dir of directories) {
    const pkg = dir === manifestDir ? info : readJson(root, dir + "package.json", { optional: true });
    const declared = typeof pkg?.packageManager === "string" && pkg.packageManager.match(/^(npm|pnpm|yarn|bun)@/);
    if (declared) return declared[1];
    const matches = Object.keys(lockfiles).filter(key => lockfiles[key].some(file => stat(root, dir + file)?.isFile()));
    if (matches.length) return matches.length === 1 ? matches[0] : null;
  }
  return null;
}

function observations(name, text) {
  const lines = text.split(/\r?\n/);
  const indents = lines.map(line => line.match(/^(\t+| +)\S/)?.[1]).filter(Boolean);
  const widths = indents.map(indent => indent.length);
  const result = {};
  if (widths.length) {
    const width = Math.min(...widths);
    if (indents.every(indent => indent.startsWith("\t"))) result.indentation = "tabs";
    else if (indents.every(indent => indent.startsWith(" ")) && [2, 4, 8].includes(width)) result.indentation = width + " spaces";
    else result.indentation = "mixed";
  }
  if (text.includes("\n")) result.line_endings = text.includes("\r\n") ? (/(^|[^\r])\n/.test(text) ? "mixed" : "CRLF") : "LF";
  const stem = name.split(".")[0];
  if (/^[a-z]\w*(-[a-z\d]+)+$/.test(stem)) result.file_naming = "kebab-case";
  else if (/^[a-z\d]+(_[a-z\d]+)+$/.test(stem)) result.file_naming = "snake_case";
  else if (/^[A-Z][a-zA-Z\d]*$/.test(stem)) result.file_naming = "PascalCase";
  else if (/^[a-z]+[A-Z]\w*$/.test(stem)) result.file_naming = "camelCase";
  const imports = lines.map(line => line.match(/^\s*import\s+(?:.*?\s+from\s+)?(['"])[^'"]+\1(;?)\s*$/)).filter(Boolean);
  if (imports.length) {
    result.import_quotes = consensus(imports.map(match => match[1] === "'" ? "single" : "double"));
    result.import_semicolons = consensus(imports.map(match => match[2] ? "yes" : "no"));
  }
  return result;
}

function consensus(values) {
  return new Set(values).size === 1 ? values[0] : "mixed";
}

function localStyle(root, dir, filename) {
  const extension = path.posix.extname(filename);
  const samples = [];
  const style = {};
  const location = dir ? safePath(root, dir.slice(0, -1)) : root;
  if (/^\.(?:[cm]?[jt]sx?|vue|svelte|css|scss|py|go|rs|java|cs|cpp|c|h)$/.test(extension)
      && (!dir || stat(root, dir.slice(0, -1))?.isDirectory())) {
    const isTest = name => /\.(?:test|spec)\./.test(name);
    const peers = readdirSync(location, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.endsWith(extension) && entry.name !== filename
        && !/(?:^\.|\.(?:min|generated|d)\.|secret|credential)/i.test(entry.name)
        && isTest(entry.name) === isTest(filename))
      .map(entry => entry.name).sort().slice(0, 8);
    for (const peer of peers) {
      const file = safePath(root, dir + peer);
      const metadata = lstatSync(file);
      if (!metadata.isFile() || metadata.size > 65536) continue;
      const text = readFileSync(file, "utf8");
      if (text.trim() && !text.includes("\0")) samples.push(observations(peer, text));
    }
  }
  for (const key of new Set(samples.flatMap(sample => Object.keys(sample)))) {
    const values = samples.map(sample => sample[key]).filter(Boolean);
    if (values.length >= 2) style[key] = consensus(values);
  }
  return { sample_count: samples.length, style };
}

export function projectConventions(root, target = "") {
  root = realpathSync(root);
  if (root === path.parse(root).root) throw new Error("Expected a project directory");
  if (target) {
    validateGuardPaths([target]);
    if (target.split("/").some(part => /^(?:\.|node_modules$|vendor$|dist$|build$)/i.test(part))) {
      throw new Error("Choose a source file outside private and generated paths");
    }
    const existing = stat(root, target);
    if (existing && !existing.isFile()) throw new Error("Expected a file path");
  }
  const parts = target.split("/");
  const filename = parts.pop();
  const directories = [""];
  for (const part of parts) directories.unshift(directories[0] + part + "/");
  const guidance = directories.flatMap(dir => configs.map(name => dir + name).filter(file => stat(root, file)?.isFile()));
  const owner = directories.find(dir => stat(root, dir + "package.json")?.isFile());
  const manifest = owner === undefined ? null : owner + "package.json";
  const info = manifest ? readJson(root, manifest) : null;
  const stack = stackNames.filter(name => [info?.dependencies, info?.devDependencies].some(group => group && Object.hasOwn(group, name)));
  const validation_scripts = Object.keys(info?.scripts ?? {})
    .filter(key => /^(?:test|lint|typecheck|type-check|check|build)(?::[a-zA-Z0-9_-]+)*$/.test(key) && typeof info.scripts[key] === "string").sort();
  const layout = folders.map(folder => (owner ?? "") + folder).filter(folder => stat(root, folder)?.isDirectory());
  return {
    manifest, manager: managerFor(root, directories, owner, info), stack, guidance, layout, validation_scripts,
    ...localStyle(root, directories[0], filename), environment_safety: "unverified",
  };
}
