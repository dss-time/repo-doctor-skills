import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sortedDirectoryEntries } from "./deterministic-files.mjs";

const require = createRequire(import.meta.url);
const scriptRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadYaml() {
  try {
    return require("yaml");
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
    const bundled = ["..", "package-assets", "skill-lint-yaml", "index.js"].join("/");
    return require(bundled);
  }
}

function parseArgs(argv) {
  const options = {
    root: process.cwd(),
    skillSchema: path.join(scriptRoot, "schemas", "skill.schema.json"),
    packSchema: path.join(scriptRoot, "schemas", "pack.schema.json"),
  };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (!["--root", "--skill-schema", "--pack-schema"].includes(flag)) {
      throw new Error(`unknown argument: ${flag}`);
    }
    const value = argv[index + 1];
    if (!value) throw new Error(`${flag} requires a path`);
    const key = flag === "--root" ? "root" : flag === "--skill-schema" ? "skillSchema" : "packSchema";
    options[key] = path.resolve(value);
    index += 1;
  }
  return options;
}

function checkIndentation(lines) {
  let blockScalarIndent = null;
  let hasContent = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trim();
    if (!trimmed) continue;
    const indent = line.length - line.trimStart().length;
    if (blockScalarIndent !== null) {
      if (indent > blockScalarIndent) continue;
      blockScalarIndent = null;
    }
    if (trimmed.startsWith("#")) continue;
    if (line.slice(0, indent).includes("\t")) {
      throw new Error(`line ${index + 1}: tabs are not allowed for indentation`);
    }
    if (indent % 2 !== 0) {
      throw new Error(`line ${index + 1}: indentation must use multiples of two spaces`);
    }
    if (!hasContent) {
      if (indent !== 0) throw new Error(`line ${index + 1}: root content must start at indentation zero`);
      hasContent = true;
    }
    if (/(?::|\s-)\s*[|>][+-]?\d*(?:\s+#.*)?$/.test(trimmed)) {
      blockScalarIndent = indent;
    }
  }
  if (!hasContent) throw new Error("document is empty");
}

function duplicateKeyName(lines, error) {
  const line = error.linePos?.[0]?.line;
  const col = error.linePos?.[0]?.col ?? 1;
  if (!line || !lines[line - 1]) return null;
  const slice = lines[line - 1].slice(Math.max(0, col - 1));
  const match = slice.match(/^["']?([^"':\s]+)["']?\s*:/);
  return match ? { line, key: match[1] } : { line, key: null };
}

export function parseYaml(source) {
  const normalized = source.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n");
  const lines = normalized.split("\n");
  checkIndentation(lines);

  const yaml = loadYaml();
  const document = yaml.parseDocument(normalized, {
    uniqueKeys: true,
    stringKeys: true,
    strict: true,
  });
  if (document.errors.length) {
    const first = document.errors[0];
    if (first.code === "DUPLICATE_KEY") {
      const detail = duplicateKeyName(lines, first);
      if (detail?.key) throw new Error(`line ${detail.line}: duplicate key ${detail.key}`);
    }
    throw new Error(first.message);
  }
  if (!document.contents) throw new Error("document is empty");
  if (!yaml.isMap(document.contents)) throw new Error("document root must be a mapping");
  return document.toJS();
}

export const parseYamlSubset = parseYaml;

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function validateSchema(value, schema, instancePath = "$") {
  const errors = [];
  const expectedType = schema.type;
  if (expectedType) {
    const actualType = Array.isArray(value) ? "array" : value === null ? "null" : typeof value;
    const matches = (Array.isArray(expectedType) ? expectedType : [expectedType]).some(type => type === "object"
      ? actualType === "object" && value !== null && !Array.isArray(value)
      : type === "integer"
        ? Number.isInteger(value)
        : actualType === type);
    if (!matches) return [`${instancePath}: expected type ${expectedType}, received ${actualType}`];
  }

  if (Object.hasOwn(schema, "const") && !sameValue(value, schema.const)) {
    errors.push(`${instancePath}: expected constant ${JSON.stringify(schema.const)}`);
  }
  if (schema.enum && !schema.enum.some((candidate) => sameValue(value, candidate))) {
    errors.push(`${instancePath}: value ${JSON.stringify(value)} is not one of ${schema.enum.map(JSON.stringify).join(", ")}`);
  }
  if (typeof value === "number" && schema.minimum !== undefined && value < schema.minimum) {
    errors.push(`${instancePath}: number is below minimum ${schema.minimum}`);
  }

  if (typeof value === "string") {
    if (schema.minLength !== undefined && [...value].length < schema.minLength) {
      errors.push(`${instancePath}: string is shorter than minLength ${schema.minLength}`);
    }
    if (schema.pattern) {
      let pattern;
      try {
        pattern = new RegExp(schema.pattern, "u");
      } catch (error) {
        errors.push(`${instancePath}: schema has invalid pattern (${error.message})`);
      }
      if (pattern && !pattern.test(value)) errors.push(`${instancePath}: string does not match pattern ${schema.pattern}`);
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${instancePath}: array has fewer than minItems ${schema.minItems}`);
    }
    if (schema.uniqueItems) {
      for (let left = 0; left < value.length; left += 1) {
        for (let right = left + 1; right < value.length; right += 1) {
          if (sameValue(value[left], value[right])) errors.push(`${instancePath}: array items ${left} and ${right} are duplicates`);
        }
      }
    }
    if (schema.items) {
      value.forEach((item, index) => errors.push(...validateSchema(item, schema.items, `${instancePath}[${index}]`)));
    }
    if (schema.contains && !value.some((item, index) => validateSchema(item, schema.contains, `${instancePath}[${index}]`).length === 0)) {
      errors.push(`${instancePath}: no array item satisfies contains`);
    }
  }

  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    for (const required of schema.required ?? []) {
      if (!Object.hasOwn(value, required)) errors.push(`${instancePath}: missing required property ${required}`);
    }
    for (const [key, child] of Object.entries(value)) {
      if (schema.properties && Object.hasOwn(schema.properties, key)) {
        errors.push(...validateSchema(child, schema.properties[key], `${instancePath}.${key}`));
      } else if (schema.additionalProperties === false) {
        errors.push(`${instancePath}: additional property ${key} is not allowed`);
      } else if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
        errors.push(...validateSchema(child, schema.additionalProperties, `${instancePath}.${key}`));
      }
    }
  }
  return errors;
}

function collectYamlFiles(directory, output = []) {
  if (!statSync(directory, { throwIfNoEntry: false })?.isDirectory()) return output;
  for (const entry of sortedDirectoryEntries(directory)) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) collectYamlFiles(target, output);
    else if (entry.isFile() && (entry.name === "skill.yaml" || entry.name === "pack.yaml")) output.push(target);
  }
  return output;
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`YAML schema validation failed:\n- ${error.message}`);
    process.exit(1);
  }

  const failures = [];
  let schemas;
  try {
    schemas = {
      "skill.yaml": JSON.parse(readFileSync(options.skillSchema, "utf8")),
      "pack.yaml": JSON.parse(readFileSync(options.packSchema, "utf8")),
    };
  } catch (error) {
    console.error(`YAML schema validation failed:\n- unable to read schema: ${error.message}`);
    process.exit(1);
  }

  const files = collectYamlFiles(path.join(options.root, "packs"));
  if (!files.length) failures.push("packs: no skill.yaml or pack.yaml files found");
  for (const file of files) {
    const relative = path.relative(options.root, file);
    let document;
    try {
      document = parseYamlSubset(readFileSync(file, "utf8"));
    } catch (error) {
      failures.push(`${relative}: YAML parse error: ${error.message}`);
      continue;
    }
    for (const error of validateSchema(document, schemas[path.basename(file)])) failures.push(`${relative}: ${error}`);
  }

  if (failures.length) {
    console.error("YAML schema validation failed:");
    for (const failure of failures) console.error(`- ${failure}`);
    process.exit(1);
  }
  const skillCount = files.filter((file) => path.basename(file) === "skill.yaml").length;
  const packCount = files.length - skillCount;
  console.log(`YAML schema validation passed for ${skillCount} skills and ${packCount} packs.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
