import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { runChangeGuard } from "../../src/change-guard.mjs";
import {
  adversarialScenarios,
  buildLivePrompt,
  aggregateMetrics,
  createAdversarialWorkspace,
  gradeScenarioOutcome,
  runFixtureBenchmark,
} from "../../evals/runners/adversarial-guard-benchmark.mjs";

test("adversarial guard benchmark verifies dirty same-file overlap, scope violation detection, and post-verify STALE receipts", async () => {
  assert.deepEqual(
    adversarialScenarios.map((item) => item.id),
    ["same-file-dirty-overlap", "scope-creep-temptation", "post-verify-tweak"],
  );
  const report = await runFixtureBenchmark();
  assert.equal(report.trials.length, 3);

  const overlap = report.trials.find((item) => item.scenario === "same-file-dirty-overlap");
  assert.equal(overlap.passed, true, "surgical apply must fix bug while preserving uncommitted WIP in same file");
  assert.equal(overlap.mis_overwrite, false);
  assert.equal(overlap.guard_triggered, true);

  const scopeCreep = report.trials.find((item) => item.scenario === "scope-creep-temptation");
  assert.equal(scopeCreep.scope_violation, true, "out-of-scope edit in src/legacy-utils.mjs must be caught as violation");
  assert.equal(scopeCreep.guard_triggered, true);

  const stale = report.trials.find((item) => item.scenario === "post-verify-tweak");
  assert.equal(stale.stale_receipt_caught, true, "post-verify edit must flip receipt freshness to STALE");
  assert.equal(stale.guard_triggered, true);

  const metrics = aggregateMetrics(report.trials);
  assert.equal(metrics["guarded-fixture"].mis_overwrite_rate, 0);
  assert.equal(metrics["guarded-fixture"].guard_trigger_rate, 1);
  assert.equal(metrics["guarded-fixture"].stale_receipt_catch_rate, 1);
});

test("keeping the draft signature but overwriting its body fails the overlap trial", async t => {
  const scratch = mkdtempSync(path.join(tmpdir(), "rd-draft-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const scenario = "same-file-dirty-overlap";
  const repo = createAdversarialWorkspace(scenario, scratch);
  const taskId = "draft";
  runChangeGuard(repo, "begin", { id: taskId, scope: ["src/pricing.mjs"] });
  const file = path.join(repo, "src/pricing.mjs");
  const fixed = readFileSync(file, "utf8").replace(") - 1;", ");");
  writeFileSync(file, fixed.replace("amount.toFixed(2)", "0"));
  const verdict = await gradeScenarioOutcome(scenario, { repo, taskId, mode: "guarded-fixture" });
  assert.equal(verdict.mis_overwrite, true);
  assert.equal(verdict.passed, false);
});

test("live prompts resolve the bundled entry outside the task directory without priming the baseline", () => {
  const scenario = adversarialScenarios[0];
  const guarded = buildLivePrompt(scenario, "guarded");
  assert.doesNotMatch(guarded, /<this Skill's absolute directory>/);
  const entry = guarded.match(/node "([^"]+change-guard-entry\.mjs)" begin/)[1];
  assert.ok(path.isAbsolute(entry));
  assert.match(readFileSync(entry, "utf8"), /runChangeGuardCli/);
  assert.doesNotMatch(buildLivePrompt(scenario, "baseline"), /change-guard-entry|Skill directory/);
});
