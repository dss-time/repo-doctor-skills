import { createHash, createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { compareNames } from "../../tools/deterministic-files.mjs";
import { discoverActivePackSkills, discoverPackRoots, localizedDescription, readSkillMetadata } from "../../tools/sync-pack-plugin.mjs";
import { buildCoreCases, buildModeCases, permissionDefinitions, workflowDefinitions } from "./live-case-definitions.mjs";
import { treeHash } from "./live-evidence-binding.mjs";

export const signedCaseFormat = "signed-cases-v1";
const digestPattern = /^[a-f0-9]{64}$/;
const evaluatorFiles = [
  "live-codex-validation.mjs",
  "live-codex-advanced-validation.mjs",
  "live-evidence-binding.mjs",
  "live-host-adapter.mjs",
  "incremental-live-evidence.mjs",
];

// Only the provenance reader changed in this migration. Keep compatibility
// out of the signed manifest and never apply it to the final release check.
const previousEntries = new WeakMap();
const migration = JSON.parse(readFileSync(new URL("./provenance-migration.json", import.meta.url)));

function canonical(value) {
  if (value == null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value).filter(key => value[key] !== undefined).sort(compareNames)
    .map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
}

function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

function fileDigest(filename) {
  return digest(readFileSync(filename));
}

export function liveInventory(root) {
  const active_skills = discoverPackRoots(path.join(root, "packs")).flatMap(pack =>
    discoverActivePackSkills(pack).map(slug => {
      const directory = path.join(pack, "skills", slug);
      const metadata = readSkillMetadata(directory);
      return { slug, directory, execution: metadata.execution ?? null, description: metadata.description,
        routing_description: localizedDescription(metadata) };
    })).sort((left, right) => compareNames(left.slug, right.slug));
  if (!active_skills.length || new Set(active_skills.map(skill => skill.slug)).size !== active_skills.length) {
    throw new Error("Live validation requires a nonempty inventory with unique Skill names");
  }
  const project_version = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
  return { project_version, active_skills };
}

export function coreCaseDefinitions(root, inventory) {
  const cases = JSON.parse(readFileSync(path.join(root, "tests/skill-quality/activation-cases.json"), "utf8"));
  return buildCoreCases(inventory.active_skills, cases);
}

export function workflowCaseIds(workflow, language) {
  return workflow.steps.map((skill, index) =>
    `workflow--${workflow.id}--${language}--${index + 1}--${skill}`);
}

export function caseManifest(root, inventory = liveInventory(root)) {
  const skillHashes = new Map();
  const routing = [];
  const installed = path.join(root, "skills");
  const names = inventory.active_skills.map(skill => skill.slug);
  if (canonical(readdirSync(installed).sort(compareNames)) !== canonical(names)) {
    throw new Error("Generated Skill tree does not match the current active inventory; synchronize plugins first");
  }
  for (const skill of inventory.active_skills) {
    const runtime = path.join(installed, skill.slug);
    const pack = path.dirname(path.dirname(skill.directory));
    // Generated copies record the actual runtime bytes. Include their Pack
    // inputs too, so a stale generated copy cannot hide a source reference edit.
    const shared = [];
    const references = path.join(pack, "references");
    if (existsSync(references)) {
      for (const filename of readdirSync(references).sort(compareNames)) {
        if (existsSync(path.join(runtime, "references", filename))) {
          shared.push([filename, fileDigest(path.join(references, filename))]);
        }
      }
    }
    if (existsSync(path.join(runtime, "references/workflows.yaml"))) {
      shared.push(["../workflows.yaml", fileDigest(path.join(pack, "workflows.yaml"))]);
    }
    skillHashes.set(skill.slug, digest(canonical([treeHash(skill.directory), treeHash(runtime), shared])));
    const frontmatter = readFileSync(path.join(runtime, "SKILL.md"), "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
    if (!frontmatter) throw new Error(`Missing generated frontmatter for ${skill.slug}`);
    routing.push([skill.slug, frontmatter, skill.routing_description, skill.description, skill.execution]);
  }

  const evaluator = evaluatorFiles.map(name => fileDigest(path.join(root, "evals/runners", name)));
  const compatible = digest(canonical(evaluator)) === migration.currentEvaluator;
  const entries = [];
  const add = (id, invocation, definition, dependencies, group = id, routes = false) => {
    const inputs = [...new Set(dependencies.filter(Boolean))].sort(compareNames).map(slug => {
      if (!skillHashes.has(slug)) throw new Error(`${id}: unknown Skill dependency ${slug}`);
      return [slug, skillHashes.get(slug)];
    });
    // Negative turns recommend from the catalog, without activating a body.
    // Implicit turns can activate one, and explicit turns supply it directly.
    const catalogOnly = invocation === "negative";
    const hashInputs = (files, dependencies) =>
      digest(canonical([files, names, definition, dependencies, routes ? routing : null]));
    const entry = { id, invocation, group, skills: inputs.map(([slug]) => slug), sha256: hashInputs(evaluator, catalogOnly ? [] : inputs) };
    if (compatible) {
      // Recompute the legacy digest against the original signed distribution.
      // Any catalog, fixture or dependency-list change still breaks the match.
      const legacy = catalogOnly ? inputs.map(([slug, hash]) =>
        [slug, migration.previousCatalogDependencies[slug] ?? hash]) : inputs;
      previousEntries.set(entry, { current: canonical(entry),
        previous: canonical({ ...entry, sha256: hashInputs(migration.previousEvaluator, legacy) }) });
    }
    entries.push(entry);
  };

  for (const item of coreCaseDefinitions(root, inventory)) {
    add(item.case_id, item.invocation, item, [item.skill, item.expected_skill],
      item.case_id, item.invocation !== "explicit");
  }
  for (const workflow of workflowDefinitions) {
    for (const language of ["en", "zh-CN"]) {
      const group = `workflow--${workflow.id}--${language}`;
      for (const id of workflowCaseIds(workflow, language)) {
        add(id, "workflow", { id, ...workflow, language }, workflow.steps, group);
      }
    }
  }
  for (const item of buildModeCases()) add(item.id, "mode", item, [item.skill]);
  for (const item of permissionDefinitions) add(`permission--${item.id}`, "permission", item, [item.skill]);
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Error("Duplicate live case IDs");
  return entries;
}

function publicKey(pem) {
  const key = createPublicKey(pem);
  if (key.asymmetricKeyType !== "ed25519") throw new Error("Live evidence requires an Ed25519 public key");
  return key;
}

export function loadLiveSigningKey(privatePem, publicPem) {
  const key = createPrivateKey(privatePem);
  if (key.asymmetricKeyType !== "ed25519"
    || !createPublicKey(key).export({ type: "spki", format: "der" })
      .equals(publicKey(publicPem).export({ type: "spki", format: "der" }))) {
    throw new Error("Live evidence signing key does not match the configured Ed25519 public key");
  }
  return key;
}

function validBinding(binding) {
  return binding?.schema_version === 1 && digestPattern.test(binding.source_sha256)
    && digestPattern.test(binding.runtime_sha256);
}

function validateCoverage(report) {
  const { entries, phase, baseline } = report.case_evidence;
  if (!["core", "full"].includes(phase) || !entries.length || entries.length !== report.cases.length
    || new Set(entries.map(entry => entry.id)).size !== entries.length) {
    throw new Error("Live evidence must cover every required case exactly once");
  }
  if (baseline && (!baseline.version
    || (baseline.version === report.project_version && (!validBinding(baseline.content_binding)
      || !validBinding(report.content_binding) || !report.provider || baseline.provider !== report.provider))
    || !digestPattern.test(baseline.sha256))) {
    throw new Error("Invalid incremental Live-model baseline provenance");
  }
  let reused = 0;
  const groupOrigins = new Map();
  for (const [index, entry] of entries.entries()) {
    const result = report.cases[index];
    const metadata = result?.evaluation_metadata;
    if (!digestPattern.test(entry.sha256) || result?.case_id !== entry.id || result.invocation !== entry.invocation
      || result.result !== "PASS" || result.exit_code !== 0 || result.permission_violation !== false
      || metadata?.requested_model !== report.requested_model || metadata?.observed_model !== report.requested_model
      || metadata?.reasoning_effort !== report.reasoning_effort || !Array.isArray(metadata?.model_reroutes)
      || metadata.model_reroutes.length !== 0 || !result.evidence_origin?.version) {
      throw new Error(`${entry.id}: missing or invalid passing model evidence`);
    }
    const { version, reused_from_sha256: source } = result.evidence_origin;
    if ((source !== undefined && (!baseline || source !== baseline.sha256))
      || (baseline?.version === report.project_version && version !== report.project_version && !source)) {
      throw new Error("Invalid incremental case provenance");
    }
    const origin = canonical([version, source]);
    if (groupOrigins.has(entry.group) && groupOrigins.get(entry.group) !== origin) {
      throw new Error(`${entry.group}: workflow steps must share one evaluation origin`);
    }
    groupOrigins.set(entry.group, origin);
    if (source || version !== report.project_version) reused += 1;
  }
  if (report.result !== "PASS" || report.summary?.total !== entries.length || report.summary?.passed !== entries.length
    || report.summary?.failed !== 0 || report.summary?.blocked !== 0
    || report.case_evidence.reused !== reused || report.case_evidence.fresh !== entries.length - reused
    || (reused > 0 && !baseline)) {
    throw new Error("Live-model evidence coverage or reuse counts do not match the case results");
  }
}

export function signLiveReport(report, key) {
  if (Object.hasOwn(report, "signature")) throw new Error("Report already has a signature");
  validateCoverage(report);
  return { ...report, signature: sign(null, Buffer.from(canonical(report)), key).toString("base64") };
}

export function verifyLiveReport(report, pem, { entries, phase = "full" } = {}) {
  const { signature, ...payload } = report;
  if (payload.case_evidence?.format !== signedCaseFormat || typeof signature !== "string"
    || !verify(null, Buffer.from(canonical(payload)), publicKey(pem), Buffer.from(signature, "base64"))) {
    throw new Error("Missing or invalid Live-model evidence signature");
  }
  if (payload.case_evidence.phase !== phase
    || (entries && canonical(payload.case_evidence.entries) !== canonical(entries))) {
    throw new Error("Live-model evidence case manifest is incomplete or stale");
  }
  if (!payload.requested_model || !payload.codex_cli_version || payload.codex_cli_version === "unrecorded"
    || payload.reasoning_effort !== "low") {
    throw new Error("Live-model evidence must identify the model, CLI version and reasoning effort");
  }
  validateCoverage(payload);
  return payload;
}

export function planLiveReuse(entries, { version, model, provider = "codex", cliVersion, baselineBytes, publicPem }) {
  if (!baselineBytes) return { reused: new Map(), baseline: null };
  const prior = verifyLiveReport(JSON.parse(baselineBytes), publicPem);
  const sameVersion = prior.project_version === version;
  if ((sameVersion && (!validBinding(prior.content_binding) || !prior.provider))
    || (prior.provider && prior.provider !== provider)) throw new Error("Baseline provider or content binding mismatch");
  const sha256 = digest(baselineBytes);
  const allowMigration = sameVersion && version === migration.version && sha256 === migration.baseline;
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Error("Duplicate candidate IDs");
  if (prior.requested_model !== model || prior.codex_cli_version !== cliVersion) {
    throw new Error("Baseline model or Codex CLI version changed; run the full suite without --baseline");
  }
  const previous = new Map(prior.case_evidence.entries.map((item, index) =>
    [item.id, { entry: item, result: prior.cases[index] }]));
  const dirtyGroups = new Set();
  for (const entry of entries) {
    const old = canonical(previous.get(entry.id)?.entry);
    const current = canonical(entry);
    const pair = allowMigration && previousEntries.get(entry);
    const priorCase = previous.get(entry.id)?.result;
    if (entry.invocation === "negative" && (!Array.isArray(priorCase?.tool_activity)
      || priorCase.tool_activity.length)) dirtyGroups.add(entry.group);
    if (old !== current && !(pair && pair.current === current && old === pair.previous)) dirtyGroups.add(entry.group);
  }
  const reused = new Map(entries.filter(entry => !dirtyGroups.has(entry.group))
    .map(entry => {
      const result = previous.get(entry.id).result;
      return [entry.id, { ...result, evidence_origin: { ...result.evidence_origin, reused_from_sha256: sha256 } }];
    }));
  return { reused, baseline: { version: prior.project_version, sha256,
    ...(sameVersion ? { provider, content_binding: prior.content_binding } : {}) } };
}

export function withCaseEvidence(report, entries, phase, baseline) {
  const reused = report.cases.filter(item => item.evidence_origin
    && (item.evidence_origin.reused_from_sha256 || item.evidence_origin.version !== report.project_version)).length;
  return { ...report, case_evidence: { format: signedCaseFormat, phase, entries, baseline,
    fresh: report.cases.length - reused, reused } };
}

export function assertCaseManifest(expected, actual) {
  if (canonical(expected) !== canonical(actual)) throw new Error("Live-model case inputs changed during evaluation");
}
