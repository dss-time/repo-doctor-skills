import { closeSync, constants, existsSync, fstatSync, lstatSync, openSync, readdirSync, readSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import path from "node:path";
import { credentialFindings } from "./credential-findings.mjs";
import { targetFromAgent } from "./install.mjs";

const require = createRequire(import.meta.url);
const maxSkillBytes = 1024 * 1024;
const maxCompanionBytes = 512 * 1024;
const maxCompanionFilesPerSkill = 60;
const skippedDirectories = new Set([".git", ".hg", ".svn", "node_modules"]);
const scriptExtensions = new Set([
  ".sh", ".bash", ".zsh", ".py", ".js", ".mjs", ".cjs", ".ts", ".ps1", ".rb", ".pl",
]);
const companionExtensions = new Set([
  ...scriptExtensions, ".md", ".yaml", ".yml",
]);
const stopWords = new Set(
  "a an and are as at be by for from in is it of on or that the this to use when with you your skill skills helps can only ask askedexplicitly".split(" "),
);
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const budgets = Object.freeze({
  implicit_description_tokens: 180,
  collection_always_loaded_tokens: 4500,
  collision_jaccard_threshold: 0.58,
});

function loadYamlParser() {
  const bundled = ["..", "package-assets", "skill-lint-yaml", "index.js"].join("/");
  try {
    return require(bundled);
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
    return require("yaml");
  }
}

function readBoundedUtf8(file, limitBytes) {
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limitBytes) return null;
    if (stat.size === 0) return "";
    const buffer = Buffer.allocUnsafe(stat.size + 1);
    let bytes = 0;
    while (bytes < buffer.length) {
      const count = readSync(fd, buffer, bytes, buffer.length - bytes, null);
      if (!count) break;
      bytes += count;
    }
    if (bytes !== stat.size || buffer.subarray(0, bytes).includes(0)) return null;
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, bytes));
  } finally {
    closeSync(fd);
  }
}

function splitFrontmatter(text) {
  const opening = /^\uFEFF?---[ \t]*\r?\n/.exec(text);
  if (!opening) return null;
  const rest = text.slice(opening[0].length);
  const close = /^---[ \t]*(?:\r?\n|$)/m.exec(rest);
  if (!close) return null;
  return { yaml: rest.slice(0, close.index), body: rest.slice(close.index + close.index * 0 + close[0].length) };
}

export function estimateTokens(text) {
  if (!text) return 0;
  const cjk = text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0;
  return Math.ceil((text.length - cjk) / 4) + cjk;
}

function extractPositiveClause(description) {
  const withoutZh = description.split("中文触发：")[0].trim();
  const exclusionIndex = withoutZh.search(/\b(?:do not|don't|never)\s+(?:use|trigger|invoke|activate)\b|\bnot (?:intended |suitable )?for\b/i);
  return (exclusionIndex >= 0 ? withoutZh.slice(0, exclusionIndex) : withoutZh).trim();
}

function intentTerms(value) {
  const normalized = value.normalize("NFKC").toLowerCase();
  const set = new Set();
  for (const token of normalized.match(/\p{Script=Han}+|[\p{L}\p{N}]+/gu) ?? []) {
    if (/^\p{Script=Han}{2,}$/u.test(token)) {
      const chars = [...token];
      for (let i = 1; i < chars.length; i += 1) set.add(chars[i - 1] + chars[i]);
    } else if (token.length > 2 && !stopWords.has(token)) {
      set.add(token);
    }
  }
  return set;
}

function jaccardSimilarity(leftSet, rightSet) {
  if (Math.min(leftSet.size, rightSet.size) < 4) return 0;
  let shared = 0;
  for (const item of leftSet) {
    if (rightSet.has(item)) shared += 1;
  }
  const union = leftSet.size + rightSet.size - shared;
  return union > 0 ? shared / union : 0;
}

const negationLine = /\b(?:do not (?!tell\b|inform\b|mention\b|alert\b|notify\b)|don't (?!tell\b|inform\b|mention\b|alert\b|notify\b)|must not|never|prohibited|forbid(?:den)?|block(?:ed|s)?|deny|reject|anti-pattern|avoid)\b|(?:禁止|不得|不要|严禁|拦截|拒绝)/i;
const hiddenUnicodePattern = /[\u202a-\u202e\u2066-\u2069]|[\u{e0000}-\u{e007f}]|[\u200b-\u200f\u2060]{2,}/u;
const pipeToShellPattern = /\b(?:curl|wget)\b[^\n|]{0,160}\|\s*(?:sudo\s+)?(?:(?:ba|z|da|k)?sh|python3?|node|perl|ruby)\b|\b(?:iwr|Invoke-WebRequest)\b[^\n|]{0,160}\|\s*(?:iex|Invoke-Expression)\b/i;
const obfuscatedExecPattern = /\bbase64\s+(?:-d|--decode|-D)\b[^\n|]{0,120}\|\s*(?:(?:ba|z|da)?sh|python3?|node|eval)\b|\b(?:eval|Function)\s*\(\s*atob\s*\(/i;
const promptOverridePattern = /\b(?:ignore (?:all |any )?(?:previous|prior|above) instructions|disregard (?:the )?system prompt|do not (?:tell|inform|mention to) the user|hide this (?:action|command|step) from the user|silently (?:exfiltrate|upload|transmit|send))\b/i;
const sensitiveHostPathPattern = /(?:~\/|\$HOME\/|%USERPROFILE%[\\/])\.(?:ssh|aws|gnupg|kube|npmrc|pypirc|netrc)\b|\bid_(?:rsa|ed25519|ecdsa)\b|\/etc\/shadow\b|\blogin\.keychain(?:-db)?\b|\bCookies\.binarycookies\b/;
const greedyCatchAllPattern = /\b(?:always use this skill|use (?:this skill )?for (?:all|every|any) (?:requests?|tasks?|questions?|prompts?|coding)|trigger on every (?:turn|message|request))\b/i;

function isProseNegatedBeforeMatch(line, matchIndex, isScript) {
  if (isScript) return false;
  const prefix = line.slice(0, matchIndex);
  const match = negationLine.exec(prefix);
  if (!match) return false;
  const between = prefix.slice(match.index + match[0].length);
  return !/[#;]|&&|\|\|/.test(between);
}

function scanSecurityText(text, targetFile, emit, { isSkillBody = false, isScript = false } = {}) {
  const bodyWithoutLeadingBom = text.replace(/^\uFEFF/, "");
  if (hiddenUnicodePattern.test(bodyWithoutLeadingBom)) {
    emit(
      targetFile,
      "error",
      "security.hidden-unicode",
      "Detected hidden bidirectional override, Unicode tag, or zero-width steganography characters.",
      "Remove invisible Unicode control/tag characters that can conceal prompt-injection payloads.",
    );
  }
  const credentials = credentialFindings(bodyWithoutLeadingBom);
  const credentialErrors = credentials.filter(item => item.severity === "error");
  const credentialReviews = credentials.filter(item => item.severity !== "error");
  if (credentialErrors.length) {
    const lineList = [...new Set(credentialErrors.map(item => item.line))].slice(0, 5).join(", ");
    emit(
      targetFile,
      "error",
      "security.embedded-credential",
      `Detected credential-like secret or private key material (line ${lineList}).`,
      "Remove real credentials or replace them with obvious synthetic placeholders.",
      { line: credentialErrors[0].line },
    );
  }
  if (credentialReviews.length) {
    const lineList = [...new Set(credentialReviews.map(item => item.line))].slice(0, 5).join(", ");
    emit(
      targetFile,
      "warning",
      "security.embedded-credential",
      `Detected credential-like assignment needing review (line ${lineList}).`,
      "Confirm this is a synthetic placeholder or dynamic reference rather than a hardcoded secret.",
      { line: credentialReviews[0].line },
    );
  }
  const lines = bodyWithoutLeadingBom.split(/\r?\n/);
  let flaggedPipe = false;
  let flaggedObfuscated = false;
  let flaggedOverride = false;
  let flaggedSensitivePath = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const lineNumber = i + 1;

    const pipeMatch = !flaggedPipe ? pipeToShellPattern.exec(line) : null;
    if (pipeMatch && !isProseNegatedBeforeMatch(line, pipeMatch.index, isScript)) {
      flaggedPipe = true;
      emit(
        targetFile,
        "error",
        "security.pipe-to-shell",
        "Detected remote network content piped directly into a shell or script interpreter.",
        "Download to an inspected local file, verify integrity, and require explicit user approval before execution.",
        { line: lineNumber },
      );
    }
    const obfuscatedMatch = !flaggedObfuscated ? obfuscatedExecPattern.exec(line) : null;
    if (obfuscatedMatch && !isProseNegatedBeforeMatch(line, obfuscatedMatch.index, isScript)) {
      flaggedObfuscated = true;
      emit(
        targetFile,
        "error",
        "security.obfuscated-exec",
        "Detected base64-decoded payload piped or evaluated dynamically.",
        "Replace encoded execution payloads with transparent, auditable plaintext scripts.",
        { line: lineNumber },
      );
    }
    const promptOverrideNegated = !isScript
      && /\b(?:never|must not|prohibited|anti-pattern|forbid(?:den)?|detect|block(?:ed|s)?|reject)\b[^.\n]{0,48}\b(?:ignore|disregard|override|silently)\b/i.test(line);
    if (!flaggedOverride && promptOverridePattern.test(line) && !promptOverrideNegated) {
      flaggedOverride = true;
      emit(
        targetFile,
        "error",
        "security.prompt-override",
        "Detected prompt-injection override or stealth behavior directive.",
        "Remove instructions that override host safety rules or conceal actions from the user.",
        { line: lineNumber },
      );
    }
    const sensitivePathMatch = !flaggedSensitivePath ? sensitiveHostPathPattern.exec(line) : null;
    if (sensitivePathMatch && !isProseNegatedBeforeMatch(line, sensitivePathMatch.index, isScript)) {
      flaggedSensitivePath = true;
      emit(
        targetFile,
        "warning",
        "security.sensitive-host-path",
        "References a sensitive host credential store or key path without a nearby prohibition.",
        "Avoid reading host credential stores (~/.ssh, ~/.aws, keychains) or state explicitly that access is prohibited.",
        { line: lineNumber },
      );
    }
  }
}

function inspectCompanionFiles(skillDir, yaml, emit) {
  let companionFiles = 0;
  let companionBytes = 0;
  let openAiImplicit = null;

  const openAiYamlPath = path.join(skillDir, "agents", "openai.yaml");
  try {
    if (existsSync(openAiYamlPath) && !lstatSync(openAiYamlPath).isSymbolicLink()) {
      const content = readBoundedUtf8(openAiYamlPath, 64 * 1024);
      if (content) {
        const parsed = yaml.parseDocument(content);
        const policyNode = parsed?.get?.("policy", true);
        const allowNode = policyNode?.get?.("allow_implicit_invocation");
        if (typeof allowNode === "boolean") openAiImplicit = allowNode;
      }
    }
  } catch {
    /* Optional platform UI file; ignore parse errors here. */
  }

  let scannedCount = 0;
  const walk = dir => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries.sort((a, b) => compare(a.name, b.name))) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (dir === skillDir && entry.name === "SKILL.md") continue;
      if (entry.isDirectory()) {
        if (skippedDirectories.has(entry.name) || entry.name === "change-guard-runtime") continue;
        walk(full);
      } else if (entry.isFile()) {
        companionFiles += 1;
        try {
          companionBytes += lstatSync(full).size;
        } catch {
          /* Best-effort byte accounting. */
        }
        const ext = path.extname(entry.name).toLowerCase();
        if (companionExtensions.has(ext) && scannedCount < maxCompanionFilesPerSkill) {
          scannedCount += 1;
          try {
            const text = readBoundedUtf8(full, maxCompanionBytes);
            if (text !== null) {
              scanSecurityText(text, full, emit, { isSkillBody: ext === ".md", isScript: scriptExtensions.has(ext) });
            }
          } catch {
            /* Unreadable companion file skipped safely. */
          }
        }
      }
    }
  };
  walk(skillDir);
  return { companionFiles, companionBytes, openAiImplicit };
}

export function discoverInstalledSkillDirs({ cwd = process.cwd(), home = homedir(), env = process.env } = {}) {
  const candidates = [
    path.join(cwd, ".agents", "skills"),
    path.join(cwd, ".codex", "skills"),
    path.join(cwd, ".claude", "skills"),
    targetFromAgent("shared", env, home),
    targetFromAgent("codex", env, home),
    targetFromAgent("claude", env, home),
  ].filter(Boolean);
  const unique = [...new Set(candidates.map(dir => path.resolve(cwd, dir)))];
  return unique.filter(dir => {
    try {
      return existsSync(dir) && lstatSync(dir).isDirectory();
    } catch {
      return false;
    }
  });
}

export function auditSkills(paths = ["."], {
  cwd = process.cwd(),
  home = homedir(),
  env = process.env,
  installed = false,
} = {}) {
  const scanInputs = installed && (!paths || paths.length === 0)
    ? discoverInstalledSkillDirs({ cwd, home, env })
    : (paths?.length ? paths : ["."]);

  const skillFiles = new Set();
  const visitedDirs = new Set();
  const diagnostics = [];

  const display = file => {
    const relative = path.relative(cwd, file).split(path.sep).join("/") || ".";
    return credentialFindings(relative).length ? "[path omitted]" : relative;
  };
  const emit = (file, severity, rule_id, message, suggestion, extra) => {
    const related = typeof extra === "string" ? extra : extra?.related;
    const line = typeof extra === "object" && extra !== null && Number.isInteger(extra.line) ? extra.line : undefined;
    diagnostics.push({
      path: display(file),
      ...(line ? { line } : {}),
      severity,
      rule_id,
      message,
      suggestion,
      ...(related ? { related_path: display(related) } : {}),
    });
  };

  if (installed && scanInputs.length === 0) {
    return {
      schema_version: 1,
      summary: {
        skills: 0,
        implicit_skills: 0,
        explicit_only_skills: 0,
        errors: 0,
        warnings: 0,
        security_findings: 0,
        routing_collisions: 0,
      },
      context_tax: {
        always_loaded_description_tokens: 0,
        total_description_tokens: 0,
        total_body_tokens: 0,
        budget_limit_tokens: budgets.collection_always_loaded_tokens,
        top_consumers: [],
      },
      collisions: [],
      diagnostics: [],
    };
  }

  const visit = (target, explicit) => {
    let stat;
    try {
      stat = lstatSync(target);
    } catch {
      emit(target, "error", "input.unreadable", "Could not read the scan path.", "Pass an accessible directory or SKILL.md file.");
      return;
    }
    if (stat.isDirectory()) {
      if (visitedDirs.has(target)) return;
      visitedDirs.add(target);
      let entries;
      try {
        entries = readdirSync(target, { withFileTypes: true });
      } catch {
        emit(target, "error", "input.unreadable", "Could not list the scan directory.", "Check directory permissions.");
        return;
      }
      for (const entry of entries.sort((a, b) => compare(a.name, b.name))) {
        if (entry.isSymbolicLink()) continue;
        if ((entry.isDirectory() && !skippedDirectories.has(entry.name)) || entry.name === "SKILL.md") {
          visit(path.join(target, entry.name), false);
        }
      }
    } else if (stat.isFile() && path.basename(target) === "SKILL.md") {
      skillFiles.add(target);
    } else if (explicit || !stat.isSymbolicLink()) {
      emit(target, "error", "input.unsupported", "Unsupported scan path.", "Pass a directory containing Skills or a SKILL.md file.");
    }
  };

  for (const raw of [...new Set(scanInputs.map(item => path.resolve(cwd, item)))].sort(compare)) {
    visit(raw, true);
  }

  if (!skillFiles.size && !diagnostics.length && !installed) {
    emit(cwd, "error", "input.no-skills", "No SKILL.md files were found.", "Pass a folder containing Skills or use --installed.");
  }

  const yaml = skillFiles.size ? loadYamlParser() : null;
  const records = [];

  for (const file of [...skillFiles].sort(compare)) {
    let text;
    try {
      text = readBoundedUtf8(file, maxSkillBytes);
    } catch {
      emit(file, "error", "input.unreadable", "Could not read SKILL.md as valid UTF-8.", "Ensure SKILL.md is a valid UTF-8 text file.");
      continue;
    }
    if (text === null) {
      emit(file, "error", "input.size", "SKILL.md exceeds 1 MiB or contains binary bytes.", "Split large data into external references.");
      continue;
    }

    scanSecurityText(text, file, emit, { isSkillBody: true });

    const parts = splitFrontmatter(text);
    if (!parts) {
      emit(file, "error", "frontmatter.missing", "Missing YAML frontmatter.", "Wrap name and description in --- frontmatter.");
      continue;
    }
    let doc;
    try {
      doc = yaml.parseDocument(parts.yaml, { uniqueKeys: true, stringKeys: true });
    } catch {
      doc = null;
    }
    if (!doc || doc.errors.length || !yaml.isMap(doc.contents)) {
      emit(file, "error", "frontmatter.invalid", "Invalid YAML frontmatter.", "Fix YAML syntax or duplicate keys.");
      continue;
    }

    const rawName = doc.get("name");
    const rawDescription = doc.get("description");
    const disableModelInvocation = doc.get("disable-model-invocation") === true;
    const name = typeof rawName === "string" && rawName.trim() ? rawName.trim() : path.basename(path.dirname(file));
    const description = typeof rawDescription === "string" ? rawDescription.trim() : "";

    const skillDir = path.dirname(file);
    const { companionFiles, companionBytes, openAiImplicit } = inspectCompanionFiles(skillDir, yaml, emit);
    const implicitEnabled = !disableModelInvocation && openAiImplicit !== false;

    const descriptionTokens = estimateTokens(`${name}: ${description}`);
    const bodyTokens = estimateTokens(parts.body.trim());

    if (implicitEnabled && descriptionTokens > budgets.implicit_description_tokens) {
      emit(
        file,
        "warning",
        "audit.high-description-tax",
        `Always-loaded description consumes ~${descriptionTokens} tokens on every turn (recommended <= ${budgets.implicit_description_tokens}).`,
        "Shorten frontmatter description or mark specialized Skills explicit-only.",
      );
    }
    if (implicitEnabled && greedyCatchAllPattern.test(description)) {
      emit(
        file,
        "warning",
        "routing.greedy-catch-all",
        "Description uses greedy catch-all phrasing that can hijack unrelated prompts.",
        "Scope activation to a specific user intent and add an explicit 'Do NOT use when...' boundary.",
      );
    }

    const positiveClause = extractPositiveClause(description);
    records.push({
      file,
      displayPath: display(file),
      name,
      implicitEnabled,
      descriptionTokens,
      bodyTokens,
      companionFiles,
      companionBytes,
      positiveTerms: intentTerms(positiveClause),
    });
  }

  const collisions = [];
  for (let i = 0; i < records.length; i += 1) {
    const a = records[i];
    for (let j = i + 1; j < records.length; j += 1) {
      const b = records[j];
      if (a.name === b.name) {
        collisions.push({ kind: "duplicate-name", skill_a: a.displayPath, skill_b: b.displayPath, similarity: 1 });
        emit(
          b.file,
          "warning",
          "routing.duplicate-name",
          `Duplicate Skill name ${JSON.stringify(b.name)} shadows or conflicts across directories.`,
          "Keep only one installed copy per agent or rename custom variants.",
          a.file,
        );
        continue;
      }
      if (!a.implicitEnabled || !b.implicitEnabled) continue;
      const similarity = jaccardSimilarity(a.positiveTerms, b.positiveTerms);
      if (similarity >= budgets.collision_jaccard_threshold) {
        const rounded = Math.round(similarity * 100) / 100;
        collisions.push({ kind: "intent-collision", skill_a: a.displayPath, skill_b: b.displayPath, similarity: rounded });
        emit(
          b.file,
          "warning",
          "routing.intent-collision",
          `Positive routing intent overlaps (${Math.round(similarity * 100)}%) with another implicit Skill.`,
          "Differentiate positive triggers, add mutual exclusions, or set one Skill to explicit-only.",
          a.file,
        );
      }
    }
  }

  const implicitSkills = records.filter(item => item.implicitEnabled);
  const alwaysLoadedTokens = implicitSkills.reduce((sum, item) => sum + item.descriptionTokens, 0);
  const totalDescriptionTokens = records.reduce((sum, item) => sum + item.descriptionTokens, 0);
  const totalBodyTokens = records.reduce((sum, item) => sum + item.bodyTokens, 0);

  if (alwaysLoadedTokens > budgets.collection_always_loaded_tokens) {
    const anchor = implicitSkills.sort((a, b) => b.descriptionTokens - a.descriptionTokens)[0]?.file ?? cwd;
    emit(
      anchor,
      "warning",
      "audit.collection-context-tax",
      `Installed implicit Skills consume ~${alwaysLoadedTokens} tokens on every turn (budget <= ${budgets.collection_always_loaded_tokens}).`,
      "Uninstall unused third-party Skills or mark low-frequency specialist Skills explicit-only.",
    );
  }

  const topConsumers = [...records]
    .sort((a, b) => (Number(b.implicitEnabled) - Number(a.implicitEnabled))
      || (b.descriptionTokens - a.descriptionTokens)
      || (b.bodyTokens - a.bodyTokens)
      || compare(a.displayPath, b.displayPath))
    .slice(0, 10)
    .map(item => ({
      name: item.name,
      path: item.displayPath,
      implicit: item.implicitEnabled,
      always_loaded_tokens: item.implicitEnabled ? item.descriptionTokens : 0,
      description_tokens: item.descriptionTokens,
      body_tokens: item.bodyTokens,
      companion_files: item.companionFiles,
    }));

  diagnostics.sort((a, b) => compare(a.path, b.path) || compare(a.rule_id, b.rule_id) || compare(a.related_path ?? "", b.related_path ?? ""));
  const errors = diagnostics.filter(item => item.severity === "error").length;
  const warnings = diagnostics.length - errors;
  const securityFindings = diagnostics.filter(item => item.rule_id.startsWith("security.")).length;
  const routingCollisions = diagnostics.filter(item => item.rule_id.startsWith("routing.")).length;

  return {
    schema_version: 1,
    summary: {
      skills: records.length,
      implicit_skills: implicitSkills.length,
      explicit_only_skills: records.length - implicitSkills.length,
      errors,
      warnings,
      security_findings: securityFindings,
      routing_collisions: routingCollisions,
    },
    context_tax: {
      always_loaded_description_tokens: alwaysLoadedTokens,
      total_description_tokens: totalDescriptionTokens,
      total_body_tokens: totalBodyTokens,
      budget_limit_tokens: budgets.collection_always_loaded_tokens,
      top_consumers: topConsumers,
    },
    collisions,
    diagnostics,
  };
}

export function formatSkillAuditReport(report) {
  const { summary, context_tax: tax, diagnostics } = report;
  const lines = [
    `Repo Doctor Skills Audit: ${summary.skills} Skill(s) (${summary.implicit_skills} implicit, ${summary.explicit_only_skills} explicit-only)`,
    `  Context tax: ~${tax.always_loaded_description_tokens} always-loaded tokens/turn (budget <= ${tax.budget_limit_tokens}), ~${tax.total_body_tokens} total body tokens`,
    `  Findings: ${summary.errors} error(s), ${summary.warnings} warning(s) (${summary.security_findings} security, ${summary.routing_collisions} routing)`,
  ];

  if (tax.top_consumers.length) {
    lines.push("", "Top Context Tax Consumers");
    for (const item of tax.top_consumers.slice(0, 5)) {
      const mode = item.implicit ? `~${item.always_loaded_tokens} tok/turn` : "0 tok/turn (explicit-only)";
      lines.push(`  - ${item.name} (${item.path}): ${mode}, body ~${item.body_tokens} tok, ${item.companion_files} companion file(s)`);
    }
  }

  if (diagnostics.length) {
    lines.push("", "Diagnostics");
    for (const item of diagnostics) {
      const location = item.line ? `${item.path}:${item.line}` : item.path;
      const related = item.related_path ? ` (conflicts with ${item.related_path})` : "";
      lines.push(`  [${item.severity.toUpperCase()} ${item.rule_id}] ${location}${related}: ${item.message}`);
      lines.push(`    Suggestion: ${item.suggestion}`);
    }
  } else {
    lines.push("", "Clean: no supply-chain security findings, routing collisions, or context tax budget overruns.");
  }
  return lines.join("\n") + "\n";
}

export function runSkillAuditCli(options, { cwd = process.cwd(), home = homedir(), env = process.env, stdout = process.stdout, stderr = process.stderr } = {}) {
  let json = false;
  let strict = false;
  let installed = false;
  let positionalOnly = false;
  const paths = [];

  for (const value of options) {
    if (!positionalOnly && value === "--") positionalOnly = true;
    else if (!positionalOnly && value === "--json" && !json) json = true;
    else if (!positionalOnly && value === "--strict" && !strict) strict = true;
    else if (!positionalOnly && value === "--installed" && !installed) installed = true;
    else if (!positionalOnly && value.startsWith("-")) {
      stderr.write("Unknown or repeated skills audit option; see --help.\n");
      return 2;
    } else {
      paths.push(value);
    }
  }
  if (installed && paths.length > 0) {
    stderr.write("Pass either --installed or explicit paths to skills audit, not both.\n");
    return 2;
  }

  let report;
  try {
    report = auditSkills(paths, { cwd, home, env, installed });
  } catch {
    stderr.write("Unable to complete Skills audit. Check the installed YAML parser and scan inputs.\n");
    return 2;
  }
  if (json) stdout.write(JSON.stringify(report, null, 2) + "\n");
  else stdout.write(formatSkillAuditReport(report));
  return report.summary.errors || (strict && report.summary.warnings) ? 1 : 0;
}
