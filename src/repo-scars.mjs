import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { credentialFindings } from "./credential-findings.mjs";
import {
  ensureDirectory,
  ensurePrivateIgnore,
  readJson,
  safePath,
  withLock,
  writeJson,
} from "./local-state-files.mjs";

const scarsFile = ".repo-doctor/scars.json";
const scarsLock = ".repo-doctor/scars.lock";
const maxScarsCount = 500;
export const scarSeverities = Object.freeze(["critical", "high", "medium"]);
const severitySet = new Set(scarSeverities);

function assertValidRoot(root) {
  const resolved = realpathSync(root);
  if (resolved === path.parse(resolved).root) {
    throw new Error("Project root must not be a filesystem root");
  }
  if (!lstatSync(resolved).isDirectory()) {
    throw new Error("Project root must be a directory");
  }
  return resolved;
}

export function validateScarId(id) {
  if (typeof id !== "string" || !/^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/.test(id) || id.includes("..")) {
    throw new Error("Invalid scar ID: expected 1-64 lowercase letters, digits, dots, underscores, or single hyphens");
  }
}

export function normalizeRepoRelativePath(candidate) {
  if (typeof candidate !== "string") {
    throw new Error("Expected a repository-relative path string");
  }
  const trimmed = candidate.trim().replace(/^\.\//, "");
  if (!trimmed || path.isAbsolute(trimmed) || trimmed.startsWith("~")
      || trimmed.includes("\\") || /[\x00-\x1f\x7f]/.test(trimmed) || /^[A-Za-z]:/.test(trimmed)) {
    throw new Error(`Expected a portable repository-relative POSIX path, got ${JSON.stringify(candidate)}`);
  }
  const parts = trimmed.split("/").filter(Boolean);
  if (!parts.length || parts.some(part => part === "." || part === "..")) {
    throw new Error(`Path must stay within the repository without '.' or '..' segments: ${JSON.stringify(candidate)}`);
  }
  return parts.join("/");
}

export function validateScarGlob(glob) {
  if (typeof glob !== "string") {
    throw new Error("Scar glob must be a non-empty string");
  }
  const trimmed = glob.trim().replace(/^\.\//, "").replace(/\/+$/, "");
  if (!trimmed || trimmed.length > 200 || path.isAbsolute(trimmed) || trimmed.startsWith("~")
      || trimmed.includes("\\") || /[\x00-\x1f\x7f]/.test(trimmed) || /^[A-Za-z]:/.test(trimmed)) {
    throw new Error("Invalid scar glob: expected a repository-relative POSIX pattern (1-200 chars)");
  }
  const parts = trimmed.split("/");
  if (parts.some(part => !part || part === "." || part === "..")) {
    throw new Error("Invalid scar glob: empty, '.', or '..' path segments are not allowed");
  }
  let braceDepth = 0;
  for (const ch of trimmed) {
    if (ch === "{") braceDepth += 1;
    else if (ch === "}") {
      braceDepth -= 1;
      if (braceDepth < 0) throw new Error("Invalid scar glob: unbalanced '}'");
    }
  }
  if (braceDepth !== 0 || braceDepth > 1) {
    throw new Error("Invalid scar glob: unbalanced '{'");
  }
  return trimmed;
}

function validateSafeText(value, label, maxLength = 280) {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string`);
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) {
    throw new Error(`${label} must be 1-${maxLength} characters`);
  }
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(trimmed)) {
    throw new Error(`${label} must not contain control or bidirectional override characters`);
  }
  if (credentialFindings(trimmed).length || credentialFindings(trimmed.normalize("NFKC")).length) {
    throw new Error(`${label} contains possible credentials; redact sensitive values`);
  }
  return trimmed;
}

function globToRegExp(pattern) {
  let regex = "^";
  let i = 0;
  while (i < pattern.length) {
    if (pattern.startsWith("**/", i)) {
      regex += "(?:.+/)?";
      i += 3;
      continue;
    }
    if (pattern.startsWith("/**", i) && i + 3 === pattern.length) {
      regex += "(?:/.*)?";
      i += 3;
      continue;
    }
    if (pattern.startsWith("**", i)) {
      regex += ".*";
      i += 2;
      continue;
    }
    const ch = pattern[i];
    if (ch === "*") {
      regex += "[^/]*";
      i += 1;
    } else if (ch === "?") {
      regex += "[^/]";
      i += 1;
    } else if (ch === "{") {
      const close = pattern.indexOf("}", i + 1);
      if (close > i + 1) {
        const choices = pattern
          .slice(i + 1, close)
          .split(",")
          .filter(Boolean)
          .map(choice => choice.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\*/g, "[^/]*"));
        regex += choices.length ? `(?:${choices.join("|")})` : "";
        i = close + 1;
      } else {
        regex += "\\{";
        i += 1;
      }
    } else {
      regex += ch.replace(/[.+^$()|[\]\\]/g, "\\$&");
      i += 1;
    }
  }
  regex += "$";
  return new RegExp(regex);
}

export function matchScarGlob(glob, candidatePath) {
  const normalizedGlob = validateScarGlob(glob);
  const normalizedPath = normalizeRepoRelativePath(candidatePath);
  if (!/[*?{}]/.test(normalizedGlob)) {
    return normalizedPath === normalizedGlob
      || normalizedPath.startsWith(`${normalizedGlob}/`)
      || normalizedGlob.startsWith(`${normalizedPath}/`);
  }
  if (globToRegExp(normalizedGlob).test(normalizedPath)) return true;
  // If candidatePath is a directory scope prefix (e.g. "src/auth") and glob is "src/auth/**",
  // wake up the scar when the directory prefix owns the glob's static prefix.
  const staticPrefixParts = [];
  for (const part of normalizedGlob.split("/")) {
    if (/[*?{}]/.test(part)) break;
    staticPrefixParts.push(part);
  }
  if (staticPrefixParts.length) {
    const staticPrefix = staticPrefixParts.join("/");
    if (staticPrefix === normalizedPath || staticPrefix.startsWith(`${normalizedPath}/`)) {
      return true;
    }
  }
  return false;
}

function validateScarRecord(entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    throw new Error("Invalid scar record in scars.json");
  }
  validateScarId(entry.id);
  const glob = validateScarGlob(entry.glob);
  const trap = validateSafeText(entry.trap, "Scar trap", 280);
  const invariant = validateSafeText(entry.invariant, "Scar invariant", 280);
  const verify = entry.verify === null || entry.verify === undefined
    ? null
    : validateSafeText(entry.verify, "Scar verify command", 200);
  const severity = entry.severity ?? "high";
  if (typeof severity !== "string" || !severitySet.has(severity)) {
    throw new Error(`Invalid scar severity ${JSON.stringify(severity)}`);
  }
  const created_at = typeof entry.created_at === "string" && /^\d{4}-\d\d-\d\dT/.test(entry.created_at)
    ? entry.created_at
    : new Date(0).toISOString();
  return { id: entry.id, glob, trap, invariant, verify, severity, created_at };
}

function readScarsDocument(root) {
  const raw = readJson(root, scarsFile, { optional: true });
  if (raw === null) return { exists: false, scars: [] };
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.schema_version !== 1 || !Array.isArray(raw.scars)) {
    throw new Error("Invalid .repo-doctor/scars.json format; expected schema_version 1");
  }
  if (raw.scars.length > maxScarsCount) {
    throw new Error(`scars.json exceeds the ${maxScarsCount}-entry limit`);
  }
  const seen = new Set();
  const scars = raw.scars.map(item => {
    const validated = validateScarRecord(item);
    if (seen.has(validated.id)) throw new Error(`Duplicate scar ID ${JSON.stringify(validated.id)} in scars.json`);
    seen.add(validated.id);
    return validated;
  });
  return { exists: true, scars };
}

export function enableSharedScarsIgnore(root) {
  ensureDirectory(root, ".repo-doctor");
  const ignoreRelative = ".repo-doctor/.gitignore";
  const ignorePath = safePath(root, ignoreRelative);
  const sharedRule = "*\n!.gitignore\n!scars.json\n";
  if (!existsSync(ignorePath)) {
    writeFileSync(ignorePath, sharedRule, { flag: "wx", mode: 0o644 });
    return true;
  }
  if (!lstatSync(ignorePath).isFile()) {
    throw new Error("Local ignore rules must be a regular file");
  }
  const existing = readFileSync(ignorePath, "utf8");
  if (existing.includes("!scars.json")) return true;
  if (existing.trim() === "*") {
    writeFileSync(ignorePath, sharedRule, { mode: 0o644 });
    return true;
  }
  const lines = existing.endsWith("\n") ? existing : `${existing}\n`;
  writeFileSync(ignorePath, `${lines}!.gitignore\n!scars.json\n`, { mode: 0o644 });
  return true;
}

export function initRepoScars(root, { apply = false, shared = false } = {}) {
  const resolved = assertValidRoot(root);
  const current = readScarsDocument(resolved);
  if (!apply) {
    return {
      status: current.exists ? "EXISTING" : "PREVIEW",
      applied: false,
      file: scarsFile,
      shared,
      total_scars: current.scars.length,
    };
  }
  ensureDirectory(resolved, ".repo-doctor");
  if (shared) enableSharedScarsIgnore(resolved);
  else ensurePrivateIgnore(resolved);
  return withLock(resolved, scarsLock, () => {
    const latest = readScarsDocument(resolved);
    if (!latest.exists) {
      writeJson(resolved, scarsFile, { schema_version: 1, scars: [] });
    }
    return {
      status: latest.exists ? "EXISTING" : "INITIALIZED",
      applied: true,
      file: scarsFile,
      shared,
      total_scars: latest.scars.length,
    };
  });
}

export function listRepoScars(root) {
  const resolved = assertValidRoot(root);
  const { exists, scars } = readScarsDocument(resolved);
  return {
    schema_version: 1,
    file: scarsFile,
    initialized: exists,
    total_scars: scars.length,
    scars,
  };
}

export function addRepoScar(root, {
  id,
  glob,
  trap,
  invariant,
  verify = null,
  severity = "high",
  shared = false,
  replace = false,
}) {
  const resolved = assertValidRoot(root);
  const record = validateScarRecord({
    id,
    glob,
    trap,
    invariant,
    verify,
    severity,
    created_at: new Date().toISOString(),
  });
  ensureDirectory(resolved, ".repo-doctor");
  if (shared) enableSharedScarsIgnore(resolved);
  else ensurePrivateIgnore(resolved);

  return withLock(resolved, scarsLock, () => {
    const { scars } = readScarsDocument(resolved);
    const existingIndex = scars.findIndex(item => item.id === record.id);
    if (existingIndex >= 0 && !replace) {
      throw new Error(`Scar ${JSON.stringify(record.id)} already exists; pass --replace to update it`);
    }
    if (existingIndex < 0 && scars.length >= maxScarsCount) {
      throw new Error(`Cannot exceed ${maxScarsCount} scars per repository`);
    }
    const nextScars = [...scars];
    const status = existingIndex >= 0 ? "updated" : "added";
    if (existingIndex >= 0) nextScars[existingIndex] = record;
    else nextScars.push(record);
    nextScars.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    writeJson(resolved, scarsFile, { schema_version: 1, scars: nextScars });
    return {
      schema_version: 1,
      status,
      file: scarsFile,
      shared,
      total_scars: nextScars.length,
      scar: record,
    };
  });
}

export function removeRepoScar(root, id) {
  const resolved = assertValidRoot(root);
  validateScarId(id);
  const current = readScarsDocument(resolved);
  if (!current.exists) {
    return { schema_version: 1, status: "not_found", id, total_scars: 0 };
  }
  return withLock(resolved, scarsLock, () => {
    const { scars } = readScarsDocument(resolved);
    const filtered = scars.filter(item => item.id !== id);
    if (filtered.length === scars.length) {
      return { schema_version: 1, status: "not_found", id, total_scars: scars.length };
    }
    writeJson(resolved, scarsFile, { schema_version: 1, scars: filtered });
    return { schema_version: 1, status: "removed", id, total_scars: filtered.length };
  });
}

export function matchRepoScars(root, candidatePaths = []) {
  const resolved = assertValidRoot(root);
  if (!Array.isArray(candidatePaths)) {
    throw new Error("candidatePaths must be an array of repository-relative paths");
  }
  const normalizedPaths = [...new Set(candidatePaths.map(normalizeRepoRelativePath))].sort();
  const { exists, scars } = readScarsDocument(resolved);
  if (!exists || !scars.length || !normalizedPaths.length) {
    return {
      schema_version: 1,
      status: "no_matches",
      queried_paths: normalizedPaths,
      total_scars: scars.length,
      matches: [],
    };
  }
  const severityRank = { critical: 0, high: 1, medium: 2 };
  const matches = [];
  for (const scar of scars) {
    const matched_paths = normalizedPaths.filter(target => matchScarGlob(scar.glob, target));
    if (matched_paths.length) {
      matches.push({ ...scar, matched_paths });
    }
  }
  matches.sort((a, b) => (severityRank[a.severity] - severityRank[b.severity]) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    schema_version: 1,
    status: matches.length ? "matched" : "no_matches",
    queried_paths: normalizedPaths,
    total_scars: scars.length,
    matches,
  };
}

export function formatScarContextAlert(matches) {
  if (!Array.isArray(matches) || !matches.length) return "";
  const lines = [
    `Repo Doctor Scar Alert (${matches.length} path-scoped historical invariant(s) matched):`,
  ];
  for (const item of matches.slice(0, 5)) {
    const verifyHint = item.verify ? ` | Verify hint (preflight first): ${item.verify}` : "";
    lines.push(`- [${item.severity.toUpperCase()}] ${item.id} (${item.glob}): Trap: ${item.trap} -> Invariant: ${item.invariant}${verifyHint}`);
  }
  if (matches.length > 5) {
    lines.push(`- ...and ${matches.length - 5} more (run "repo-doctor-skills scars match" for full list).`);
  }
  return lines.join("\n");
}
