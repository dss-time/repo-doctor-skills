import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseYamlSubset } from "./validate-yaml-schemas.mjs";

export function posixRelative(root, filename) {
  return path.relative(root, filename).split(path.sep).join("/") || ".";
}

export function readYamlFile(filename) {
  return parseYamlSubset(readFileSync(filename, "utf8"));
}

export function yamlString(value) {
  return JSON.stringify(value);
}

export function sha256File(filename) {
  return createHash("sha256").update(readFileSync(filename)).digest("hex");
}

export function sameNames(left, right) {
  return JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
}

export function englishArtifactBody(content, target = "") {
  let body = content.replace(/^---\n[\s\S]*?\n---\n/, "");
  if (target === "qwen-en" || target === "kimi-en") {
    body = body.replace(/^([\s\S]*?\n## Permissions\b)/, (header) => header.replace(/ 中文触发：[^\n]*/g, ""));
  }
  return body;
}
