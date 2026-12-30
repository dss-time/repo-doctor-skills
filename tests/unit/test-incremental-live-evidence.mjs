import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { recommendedSkills } from "../../src/install.mjs";
import { fileURLToPath } from "node:url";
import {
  caseManifest, loadLiveSigningKey, planLiveReuse, signLiveReport, verifyLiveReport, withCaseEvidence,
} from "../../evals/runners/incremental-live-evidence.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const pem = publicKey.export({ type: "spki", format: "pem" });
const model = "test-model";
const cliVersion = "test-cli 1.0.0";
const oldVersion = "0.12.0";
const newVersion = "0.13.0";
const original = caseManifest(root);

function passingReport(entries = original, version = oldVersion, previous = new Map(), baseline = null) {
  const cases = entries.map(entry => previous.get(entry.id) ?? ({
    case_id: entry.id,
    invocation: entry.invocation,
    exit_code: 0,
    permission_violation: false, tool_activity: [],
    result: "PASS",
    evidence_origin: { version },
    evaluation_metadata: { requested_model: model, observed_model: model, reasoning_effort: "low", model_reroutes: [] },
  }));
  return withCaseEvidence({
    project_version: version, requested_model: model, reasoning_effort: "low", codex_cli_version: cliVersion,
    result: "PASS", cases, summary: { total: cases.length, passed: cases.length, failed: 0, blocked: 0 },
  }, entries, "full", baseline);
}

function plan(entries, baselineBytes = JSON.stringify(signLiveReport(passingReport(), privateKey)), overrides = {}) {
  return planLiveReuse(entries, { version: newVersion, model, cliVersion, baselineBytes, publicPem: pem, ...overrides });
}

test("a compatible signed baseline reuses exact case evidence and preserves its original run version", () => {
  const { reused, baseline } = plan(original);
  assert.equal(reused.size, original.length);
  assert.equal(baseline.version, oldVersion);
  assert.match(baseline.sha256, /^[a-f0-9]{64}$/);
  const report = signLiveReport(passingReport(original, newVersion, reused, baseline), privateKey);
  const verified = verifyLiveReport(JSON.parse(JSON.stringify(report)), pem, { entries: original });
  assert.equal(verified.case_evidence.fresh, 0);
  assert.equal(verified.case_evidence.reused, original.length);
  assert.equal(verified.cases[0].evidence_origin.version, oldVersion);
  assert.equal(plan(original, null).reused.size, 0);
});

test("unsigned, tampered, incomplete, blocked, rerouted and incompatible reports fail closed", () => {
  const raw = passingReport();
  const signed = signLiveReport(raw, privateKey);
  assert.throws(() => plan(original, JSON.stringify(raw)), /signature/);
  assert.throws(() => plan(original, JSON.stringify({ ...signed, project_version: "0.11.0" })), /signature/);
  assert.throws(() => plan(original, JSON.stringify(signed), { cliVersion: "test-cli 2" }), /CLI version changed/);
  assert.throws(() => plan(original, JSON.stringify(signed), { model: "other-model" }), /model.*changed/);
  const other = generateKeyPairSync("ed25519");
  assert.throws(() => verifyLiveReport(signed, other.publicKey.export({ type: "spki", format: "pem" }), { entries: original }), /signature/);
  assert.throws(() => loadLiveSigningKey(other.privateKey.export({ type: "pkcs8", format: "pem" }), pem), /does not match/);
  const incomplete = signLiveReport(passingReport(original.slice(1)), privateKey);
  assert.throws(() => verifyLiveReport(incomplete, pem, { entries: original }), /incomplete or stale/);
  assert.equal(plan(original, JSON.stringify(incomplete)).reused.has(original[0].id), false);
  raw.cases[0].result = "BLOCKED";
  assert.throws(() => signLiveReport(raw, privateKey), /invalid passing model evidence/);
  raw.cases[0].result = "PASS";
  raw.cases[0].evaluation_metadata.model_reroutes.push({ from: model, to: "other" });
  assert.throws(() => signLiveReport(raw, privateKey), /invalid passing model evidence/);
});

test("body, shared inputs, routing and fixtures invalidate their dependent cases without lowering coverage", t => {
  const temp = mkdtempSync(path.join(os.tmpdir(), "incremental-live-test-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  for (const filename of ["packs", "skills", "evals/runners", "package.json", "tests/skill-quality/activation-cases.json"]) {
    const destination = path.join(temp, filename);
    mkdirSync(path.dirname(destination), { recursive: true });
    cpSync(path.join(root, filename), destination, { recursive: true });
  }
  const withChange = (relative, change, verify) => {
    const file = path.join(temp, relative);
    const before = readFileSync(file, "utf8");
    writeFileSync(file, change(before));
    try { verify(caseManifest(temp)); }
    finally { writeFileSync(file, before); }
  };

  withChange("evals/runners/live-host-adapter.mjs", body => body + "\n// changed host", entries => {
    assert.equal(plan(entries).reused.size, 0);
  });
  const adjacent = original.find(item => item.invocation === "negative" && item.skills.includes("debug-and-fix"));
  withChange("skills/debug-and-fix/SKILL.md", body => body + "\nNew behavior", entries => {
    const { reused } = plan(entries);
    assert.ok(reused.has(adjacent.id));
    assert.ok(!reused.has("debug-and-fix--explicit-en"));
    assert.ok(!reused.has("debug-and-fix--implicit-en"));
  });
  withChange("skills/debug-and-fix/SKILL.md", body => body.replace("description:", "description: changed"), entries => {
    assert.ok(!plan(entries).reused.has(adjacent.id));
  });
  const skill = "safe-code-review";
  const ownCase = `${skill}--explicit-en`;
  const unrelated = "report-writer--explicit-en";
  withChange(`skills/${skill}/SKILL.md`, body => body + "\nAdditional instructions.\n", entries => {
    assert.equal(entries.length, original.length);
    const { reused } = plan(entries);
    assert.equal(reused.has(ownCase), false);
    assert.equal(reused.has(unrelated), true);
    const workflows = entries.filter(entry => entry.invocation === "workflow" && entry.skills.includes(skill));
    assert.ok(workflows.length > 0 && workflows.every(entry => !reused.has(entry.id)));
  });

  withChange("packs/engineering/repo-doctor/references/user-workspace-safety.en.md",
    body => body + "\nShared source changed.\n", entries => {
      const { reused } = plan(entries);
      assert.equal(reused.has("safe-fix-implementation--explicit-en"), false);
      assert.equal(reused.has(unrelated), true);
    });

  withChange(`skills/${skill}/SKILL.md`, body => body.replace("中文触发", "中文线索"), entries => {
    const { reused } = plan(entries);
    assert.equal(reused.has("report-writer--implicit-en"), false);
    assert.equal(reused.has(unrelated), true);
  });

  withChange("tests/skill-quality/activation-cases.json", json => {
    const fixtures = JSON.parse(json);
    fixtures.find(entry => entry.kind === "positive" && entry.subject_skill === skill
      && entry.expected_skill === skill && entry.locale === "en").input += " Updated fixture.";
    return JSON.stringify(fixtures);
  }, entries => {
    const { reused } = plan(entries);
    assert.equal(reused.has(ownCase), false);
    assert.equal(reused.has(`${skill}--explicit-zh-CN`), true);
  });
});

test("the recommended plan covers every dependent case and cannot certify the full suite", async () => {
  const saved = process.argv;
  try {
    process.argv = [...saved, "--plan", "--recommended-only"];
    const { releaseEntries } = await import("../../evals/runners/live-codex-validation.mjs");
    const entries = releaseEntries();
    const expected = original.filter(item => item.skills.some(skill => recommendedSkills.includes(skill)));
    assert.deepEqual(entries, expected);
    const groups = new Set(entries.map(entry => entry.group));
    assert.deepEqual(entries, original.filter(entry => groups.has(entry.group)));
    assert.ok(entries.length > 0 && entries.length < original.length);
    const signed = signLiveReport(passingReport(entries), privateKey);
    verifyLiveReport(signed, pem, { entries });
    assert.throws(() => verifyLiveReport(signed, pem, { entries: original }), /incomplete or stale/);
  } finally {
    process.argv = saved;
  }
});

test("same-version candidates bind reused cases to the signed source and rerun whole changed groups", () => {
  const binding = { schema_version: 1, source_sha256: "a".repeat(64), runtime_sha256: "b".repeat(64) };
  const report = { ...passingReport(original, newVersion), provider: "codex", content_binding: binding };
  const bytes = JSON.stringify(signLiveReport(report, privateKey));
  assert.throws(() => plan(original, bytes, { provider: "other" }), /provider/);
  assert.throws(() => plan(original, JSON.stringify(signLiveReport(passingReport(original, newVersion), privateKey))), /binding/);
  assert.throws(() => plan([...original, original[0]], bytes), /Duplicate/);
  const changed = structuredClone(original);
  const first = changed.find(item => item.invocation === "workflow");
  first.sha256 = "0".repeat(64);
  const { reused, baseline } = plan(changed, bytes);
  for (const entry of changed) assert.equal(reused.has(entry.id), entry.group !== first.group);
  const next = { ...passingReport(changed, newVersion, reused, baseline), provider: "codex",
    content_binding: { ...binding, runtime_sha256: "c".repeat(64) } };
  assert.equal(verifyLiveReport(signLiveReport(next, privateKey), pem, { entries: changed }).case_evidence.reused, reused.size);
  const item = next.cases.find(result => reused.has(result.case_id));
  item.evidence_origin.reused_from_sha256 = "f".repeat(64);
  assert.throws(() => signLiveReport(next, privateKey), /provenance/);
});
