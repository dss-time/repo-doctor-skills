import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync, symlinkSync, cpSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseYamlSubset, validateSchema } from '../../tools/validate-yaml-schemas.mjs';
import { discoverSkillInventory } from '../../tools/validate-workflows.mjs';
import { createTask, captureEvidence, operationBinding, evidenceValidity, validationPlan, digest, taskBinding, reviewBinding, nextAction, advance,
  finishStep, reopen, recoveredExecutionBinding, recoveryBinding, reconciliationBinding, encodeTask, restoreTask, fingerprint } from '../../packs/engineering/repo-doctor/references/workflow-coordination.mjs';

const registry = parseYamlSubset(readFileSync('packs/engineering/repo-doctor/workflows.yaml', 'utf8'));
const inventory = discoverSkillInventory(process.cwd());
function setup(t, selector = { skill_id: 'documentation-sync' }) {
  const root = mkdtempSync(path.join(tmpdir(), 'rd-coordination-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const name of ['src', 'tests', 'snapshots']) mkdirSync(path.join(root, name));
  for (const [name, text] of Object.entries({ 'README.md': 'helo', 'facts.txt': 'settled scope', 'src/main.mjs': 'export const add = (a,b) => a+b;',
    'tests/main.mjs': "import assert from 'node:assert/strict'; import {add} from '../src/main.mjs'; assert.equal(add(2,3),5);",
    'snapshots/broken.mjs': "import assert from 'node:assert/strict'; assert.equal(2-3,5);", 'lock.json': '{}', 'other.txt': 'unrelated' })) writeFileSync(path.join(root, name), text);
  const task = createTask({ id: 'fixture', goal: 'Deliver behavior', acceptance: ['behavior'], ...selector }, registry, inventory);
  const stages = task.workflow_id ? registry.workflows[task.workflow_id].stages : [{ id: 'task', skill: task.skill_id, type: 'skill', permission: inventory.get(task.skill_id).permissions.write_files ? 'write_scoped' : 'read_only' }];
  const host = { root, registry, inventory, scopeReviewed: true, continuationAuthorized: true, execution: 'same_agent',
    environment: { node: process.version, platform: process.platform }, trustedEvidence: new Set(), conditions: {}, requests: {}, grants: [],
    capabilities: { read_files: true, write_files: true, run_shell_commands: true, access_network: false, destructive_actions_allowed: false },
    skillChecks: {}, recoveryChecks: new Map(), risks: [], reviewBinding: 'diff-1', deliveryRequirements: [], reuse: {} };
  function evidence(id, claims = [], extra = {}) {
    const e = captureEvidence(root, { id, operation_binding: operationBinding(host), task_binding: taskBinding(task), kind: 'analysis', source: `fixture:${id}`, summary: id, dependencies: ['facts.txt'], coverage_complete: true,
      result: 'pass', claims, ...extra, ...(claims.some(c => c.startsWith('stage:')) ? { request_binding: digest(host.requests[claims.find(c => c.startsWith('stage:')).slice(6)]), execution_attempt: task.steps[claims.find(c => c.startsWith('stage:')).slice(6)].attempts, execution_nonce: task.steps[claims.find(c => c.startsWith('stage:')).slice(6)].execution_nonce } : {}) }, host.environment);
    task.evidence.push(e); host.trustedEvidence.add(digest(e)); return e;
  }
  const facts = evidence('facts');
  for (const stage of stages) {
    if (stage.condition && stage.condition !== 'always') host.conditions[stage.condition] = { value: true, reason: 'fixture scope explicitly assessed', evidence_ids: [facts.id] };
    if (stage.type === 'gate') continue;
    const caps = stage.permission === 'write_scoped' ? ['read_files', 'write_files'] : ['read_files'];
    host.requests[stage.id] = { capabilities: caps, paths: ['README.md', 'src/main.mjs', 'tests/main.mjs'] };
    host.skillChecks[stage.id] = { allowed: true, source: 'Fixture explicitly assessed Skill body and mode', request_binding: digest(host.requests[stage.id]), skill_binding: digest(inventory.get(stage.skill)) };
    for (const capability of caps) host.grants.push({ task_id: task.id, capability, skills: [stage.skill], paths: [...host.requests[stage.id].paths], source: 'fixture user scope' });
  }
  const workflowStops = task.workflow_id ? registry.workflows[task.workflow_id].stop_conditions : [];
  for (const name of new Set([...workflowStops, ...stages.flatMap(s => s.stop_conditions ?? [])])) host.conditions[name] = { value: false, reason: 'Fixture explicitly checked stop predicate', evidence_ids: [facts.id] };
  function setCondition(name, value) { host.conditions[name] = { value, reason: 'explicit assessed fixture condition', evidence_ids: ['facts'] }; }
  function complete(action, extra = {}) {
    const e = evidence(`result-${action.stage}-${task.evidence.length}`, [`stage:${action.stage}`], { skill: action.skill, ...extra });
    finishStep(task, action.stage, [e.id], host); return e;
  }
  function pump(stopAt = null) {
    const actions = [];
    for (let guard = 0; guard < 100; guard++) {
      const a = nextAction(task, host); if (a.stage === stopAt) return actions;
      if (!['execute', 'approve', 'skip', 'reuse'].includes(a.action)) return [...actions, a];
      advance(task, host); actions.push(a);
      if (a.action === 'execute') complete(a, a.skill === 'safe-code-review' ? { kind: 'review', independent: true, review_basis: host.reviewBinding } : {});
    }
    throw new Error('Workflow did not converge');
  }
  function runTest() {
    const result = spawnSync(process.execPath, ['tests/main.mjs'], { cwd: root, encoding: 'utf8' });
    return evidence(`test-${task.evidence.length}`, ['acceptance:behavior', 'behavior-validation', 'regression-validation'], {
      kind: 'test', command: `${process.execPath} tests/main.mjs`, cwd: '.', exit_code: result.status,
      result: result.status === 0 ? 'pass' : 'fail', dependencies: ['src', 'tests', 'lock.json'] });
  }
  return { root, task, host, evidence, setCondition, complete, pump, runTest };
}

test('A: one documentation edit, no Router, interview, tickets or full regression', t => {
  const f = setup(t); const a = advance(f.task, f.host); assert.equal(a.skill, 'documentation-sync');
  writeFileSync(path.join(f.root, 'README.md'), 'hello');
  assert.equal(readFileSync(path.join(f.root, 'README.md'), 'utf8'), 'hello');
  f.complete(a, { dependencies: ['README.md'], claims: ['stage:task', 'acceptance:behavior'] });
  assert.equal(nextAction(f.task, f.host).action, 'complete');
  assert.equal(f.task.history.filter(e => e.status === 'running').length, 1);
});

test('B: diagnosed local fix uses one Skill and actual focused regression', t => {
  const f = setup(t, { skill_id: 'safe-fix-implementation' });
  writeFileSync(path.join(f.root, 'src/main.mjs'), 'export const add=(a,b)=>a-b;');
  const initialFailure = f.runTest(); assert.equal(initialFailure.result, 'fail');
  f.host.failureRepairs = new Map([[digest(initialFailure), { source: 'Fixture authorized diagnosis/repair path for this observed failure', stages: Object.fromEntries(Object.entries(f.host.requests).map(([id, request]) => [id, digest(request)])) }]]);
  const a = advance(f.task, f.host);
  writeFileSync(path.join(f.root, 'src/main.mjs'), 'export const add=(a,b)=>a+b;');
  const green = f.runTest(); assert.equal(green.result, 'pass');
  f.complete(a, { dependencies: ['src/main.mjs'] });
  assert.equal(nextAction(f.task, f.host).action, 'complete');
  writeFileSync(path.join(f.root, 'other.txt'), 'unrelated edit');
  assert.equal(evidenceValidity(green, f.host).status, 'valid');
  writeFileSync(path.join(f.root, 'lock.json'), '{"version":2}');
  assert.equal(validationPlan([green], f.host)[0].action, 'rerun');
});

test('C: unknown root cause cannot complete diagnosis without an observed failure signal', t => {
  const f = setup(t, { workflow_id: 'bug-repair' });
  writeFileSync(path.join(f.root, 'src/main.mjs'), 'export const add=(a,b)=>a-b;');
  const initialFailure = f.runTest(); assert.equal(initialFailure.result, 'fail');
  f.host.failureRepairs = new Map([[digest(initialFailure), { source: 'Fixture authorized diagnosis/repair path for this observed failure', stages: Object.fromEntries(Object.entries(f.host.requests).map(([id, request]) => [id, digest(request)])) }]]);
  f.pump('root-cause');
  const a = advance(f.task, f.host); assert.equal(a.skill, 'bug-root-cause-analysis');
  assert.throws(() => f.complete(a), /Completion requires/);
  const failure = spawnSync(process.execPath, ['snapshots/broken.mjs'], { cwd: f.root, encoding: 'utf8' });
  assert.notEqual(failure.status, 0);
  const signal = f.evidence('signal', [], { kind: 'signal', dependencies: ['snapshots'], command: `${process.execPath} snapshots/broken.mjs`, cwd: '.', exit_code: failure.status,
    observed_target_failure: true, success_criterion: '2+3 equals 5', failure_criterion: 'subtraction produces -1' });
  f.complete(a, { signal_ids: [signal.id] });
  f.setCondition('shared_contract_affected', false);
  f.setCondition('regression_test_required', false); f.setCondition('regression_after_fix', false); f.setCondition('candidate_available', false);
  f.pump('fix'); const fix = advance(f.task, f.host);
  writeFileSync(path.join(f.root, 'src/main.mjs'), 'export const add=(a,b)=>a+b;');
  f.complete(fix, { dependencies: ['src'] });
  assert.equal(f.runTest().result, 'pass');
  const actions = f.pump(); assert.equal(actions.at(-1).action, 'complete');
  assert.equal(f.task.steps.impact.status, 'skipped');
  assert.equal(f.task.steps['root-cause'].attempts, 1);
});

test('D: cross-module delivery retains specification, impact, implementation, tests and independent review', t => {
  const f = setup(t, { workflow_id: 'feature-delivery' });
  f.setCondition('material_decisions_open', false); f.setCondition('candidate_available', false);
  f.setCondition('test_changes_required', false); f.setCondition('test_changes_authorized', false);
  const spec = f.evidence('existing-spec', ['stage:specification'], { skill: 'requirements-clarification' }); f.host.reuse.specification = [spec.id];
  f.host.requests.implementation.paths.push('src/math.mjs');
  for (const grant of f.host.grants.filter(g => g.skills.includes('feature-implementation'))) grant.paths.push('src/math.mjs');
  f.host.skillChecks.implementation.request_binding = digest(f.host.requests.implementation);
  f.pump('implementation'); const implementation = advance(f.task, f.host);
  writeFileSync(path.join(f.root, 'src/math.mjs'), 'export const sum=(a,b)=>a+b;');
  writeFileSync(path.join(f.root, 'src/main.mjs'), "import {sum} from './math.mjs'; export const add=(a,b)=>sum(a,b);");
  f.task.changes = [{ path: 'src/math.mjs', source: 'fixture implementation' }, { path: 'src/main.mjs', source: 'fixture implementation' }];
  f.complete(implementation, { dependencies: ['src'] });
  assert.equal(f.runTest().result, 'pass');
  f.host.reviewBinding = reviewBinding(f.root, f.task, 'fixture-base', ['src', 'tests']);
  const actions = f.pump(); assert.equal(actions.at(-1).action, 'complete');
  assert.equal(f.task.steps.specification.status, 'reused'); assert.equal(f.task.steps.clarification.status, 'skipped');
  for (const id of ['impact', 'plan', 'implementation', 'review', 'test-gap']) assert.equal(f.task.steps[id].status, 'completed');
  writeFileSync(path.join(f.root, 'tests/extra.mjs'), 'export {};');
  f.host.reviewBinding = reviewBinding(f.root, f.task, 'fixture-base', ['src', 'tests']);
  assert.equal(nextAction(f.task, f.host).stage, 'review');
});

test('E: a fast security/database request cannot bypass specialist evidence or write grants', t => {
  for (const risk of ['security', 'database', 'public-interface']) {
    const f = setup(t, { skill_id: 'safe-fix-implementation' }); f.host.risks = [risk];
    assert.equal(nextAction(f.task, f.host).action, 'risk_check');
    for (const r of registry.coordination.risk_requirements[risk].before_write) f.evidence(r.claim, [r.claim], { skill: r.skill });
    const grants = f.host.grants; f.host.grants = []; assert.equal(nextAction(f.task, f.host).action, 'permission_blocked');
    f.task.permission_refs.push({ claim: 'user authorized all' }); assert.equal(nextAction(f.task, f.host).action, 'permission_blocked');
    f.host.grants = grants; const a = advance(f.task, f.host); f.complete(a); f.runTest();
    assert.equal(nextAction(f.task, f.host).action, 'evidence_insufficient');
    for (const r of registry.coordination.risk_requirements[risk].before_delivery.filter(r => r.kind !== 'test')) f.evidence(r.claim, [r.claim], { skill: r.skill, kind: r.kind || 'analysis', independent: true, review_basis: f.host.reviewBinding });
    assert.equal(nextAction(f.task, f.host).action, 'complete');
  }
});

test('F: interrupted writes never replay; restored context cannot restore authority', t => {
  const f = setup(t); advance(f.task, f.host);
  const restored = restoreTask(encodeTask(f.task), registry, inventory);
  assert.equal(restored.steps.task.status, 'interrupted');
  assert.equal(nextAction(restored, f.host).reason, 'recovered_execution_state_needs_reconciliation');
  assert.throws(() => reopen(restored, 'task', f.host, { reason: 'resume', source: 'host' }), /reconciled/);
  f.host.recoveryChecks.set(recoveryBinding(restored, f.host), { source: 'Fixture inspected all checkpoint effects', originalProjectBindings: { task: digest(realpathSync(f.root)) }, reconciled: true, failureEvidence: [] });
  f.host.reconciled = new Set([reconciliationBinding(restored, 'task', f.host)]); reopen(restored, 'task', f.host, { reason: 'no mutation occurred', source: 'inspection', safeToRetry: true });
  f.host.recoveredExecutionChecks = new Map([[recoveredExecutionBinding(restored,'task',f.host),{source:'Fixture verified no mutation occurred',disposition:'not_executed'}]]);
  assert.equal(nextAction(restored, f.host).reason, 'recovered_execution_needs_explicit_disposition');
  f.host.recoveredExecutionChecks.set(recoveredExecutionBinding(restored, 'task', f.host),
    { source: 'Fixture inspected interrupted attempt and confirmed safe retry', disposition: 'safe_retry' });
  assert.equal(nextAction(restored, f.host).reason, 'recovered_execution_needs_explicit_disposition');
  f.host.reconciled.add(reconciliationBinding(restored, 'task', f.host));
  assert.equal(nextAction(restored, f.host).action, 'execute');
  f.host.trustedEvidence.clear(); assert.equal(evidenceValidity(f.task.evidence[0], f.host).status, 'unknown');
  f.host.grants = []; assert.equal(nextAction(restored, f.host).action, 'permission_blocked');
});

test('F: completed writes with stale evidence require reconciliation, not blind retry', t => {
  const f = setup(t); const a = advance(f.task, f.host); f.complete(a, { dependencies: ['README.md'] });
  writeFileSync(path.join(f.root, 'README.md'), 'changed externally');
  assert.equal(nextAction(f.task, f.host).reason, 'stale_write_result_needs_reconciliation');
});

test('G: review failure reopens fix and review, preserving unaffected test evidence', t => {
  const f = setup(t, { workflow_id: 'feature-delivery' });
  f.setCondition('material_decisions_open', false); f.setCondition('test_changes_required', false); f.setCondition('test_changes_authorized', false); f.setCondition('candidate_available', false);
  const green = f.runTest(); f.pump('review'); const a = advance(f.task, f.host);
  finishStep(f.task, a.stage, [], f.host, 'acceptance mismatch');
  assert.equal(nextAction(f.task, f.host).action, 'validation_failed');
  f.host.reconciled = new Set([reconciliationBinding(f.task, 'implementation', f.host)]);
  reopen(f.task, 'implementation', f.host, { reason: 'review finding; current diff inspected', source: 'review:1', safeToRetry: true });
  assert.equal(f.task.steps.specification.status, 'completed'); assert.equal(f.task.steps.review.status, 'pending');
  assert.equal(validationPlan([green], f.host)[0].action, 'reuse');
  f.host.reviewBinding = 'corrected-diff'; const actions = f.pump(); assert.equal(actions.at(-1).action, 'complete');
  assert.equal(f.task.steps.review.attempts, 2);
});

test('Unknown applicability does not skip; required false condition does not advance', t => {
  const f = setup(t, { workflow_id: 'feature-delivery' }); f.pump('clarification');
  delete f.host.conditions.material_decisions_open; assert.equal(nextAction(f.task, f.host).action, 'evidence_insufficient');
  f.setCondition('material_decisions_open', false); advance(f.task, f.host); f.setCondition('material_decisions_closed', false);
  assert.match(nextAction(f.task, f.host).reason, /required_condition_false/);
});

test('Added/deleted files, environment changes and unknown dependencies invalidate precisely', t => {
  const f = setup(t); const e = f.runTest();
  writeFileSync(path.join(f.root, 'src/new.mjs'), 'export const x=1;'); assert.equal(evidenceValidity(e, f.host).status, 'stale');
  rmSync(path.join(f.root, 'src/new.mjs')); assert.equal(evidenceValidity(e, f.host).status, 'valid');
  f.host.environment.node = 'different'; assert.equal(evidenceValidity(e, f.host).status, 'stale');
  delete f.host.environment.node; assert.equal(evidenceValidity(e, f.host).status, 'unknown');
  const unknown = f.evidence('incomplete', [], { coverage_complete: false }); assert.equal(evidenceValidity(unknown, f.host).status, 'unknown');
});

test('Context tampering and registry drift cannot reuse evidence', t => {
  const f = setup(t); const text = JSON.parse(encodeTask(f.task)); text.evidence[0].summary = 'tampered';
  const restored = restoreTask(JSON.stringify(text), registry, inventory); assert.equal(evidenceValidity(restored.evidence[0], f.host).status, 'unknown');
  assert.throws(() => restoreTask(encodeTask(f.task), { ...registry, version: 999 }, inventory), /Registry changed|Unknown/);
});

test('Skill restrictions and scoped grants are intersected, not unioned', t => {
  const f = setup(t, { skill_id: 'safe-code-review' }); f.host.requests.task.capabilities.push('write_files');
  assert.equal(nextAction(f.task, f.host).action, 'permission_blocked');
  const g = setup(t); g.host.requests.task.paths.push('private.txt'); assert.match(nextAction(g.task, g.host).reason, /path_not_authorized/);
  g.host.requests.task.paths = ['../outside']; assert.equal(nextAction(g.task, g.host).reason, 'explicit_paths_missing');
});

test('Review completion rejects implementation self-evaluation', t => {
  const f = setup(t, { skill_id: 'safe-code-review' }); const a = advance(f.task, f.host);
  assert.throws(() => f.complete(a, { kind: 'review', independent: false, review_basis: f.host.reviewBinding }), /independent review/);
});

test('Conditions can reopen; unsupported host falls back to manual handoff', t => {
  const f = setup(t); f.host.execution = 'unavailable'; assert.equal(nextAction(f.task, f.host).mode, 'manual_handoff');
  f.host.openDecisions = ['data retention']; assert.equal(nextAction(f.task, f.host).action, 'decision_required');
});

test('Dependency traversal and symlink escape are rejected', t => {
  const f = setup(t); assert.throws(() => fingerprint(f.root, '../outside'), /relative/);
  symlinkSync('/tmp', path.join(f.root, 'escape')); assert.throws(() => fingerprint(f.root, 'escape'), /Symlink/);
});

test('New risks and stop conditions interrupt an otherwise valid flow', t => {
  const f = setup(t, { skill_id: 'safe-fix-implementation' });
  const a = advance(f.task, f.host); f.complete(a); f.runTest();
  assert.equal(nextAction(f.task, f.host).action, 'complete');
  f.host.risks = ['security']; assert.equal(nextAction(f.task, f.host).reason, 'delivery_not_proven');
  f.host.risks = ['unclassified']; assert.equal(nextAction(f.task, f.host).missing[0].claim, 'unclassified-risk:unclassified');
  const g = setup(t, { workflow_id: 'feature-delivery' }); g.setCondition('material_decision_unresolved', true);
  assert.equal(nextAction(g.task, g.host).action, 'blocked');
});

test('Persisted gate approval never replaces current authorization', t => {
  const f = setup(t, { workflow_id: 'feature-delivery' }); f.setCondition('material_decisions_open', false);
  f.pump('implementation'); assert.equal(f.task.steps['implementation-approval'].status, 'completed');
  const restored = restoreTask(encodeTask(f.task), registry, inventory);
  f.host.recoveryChecks.set(recoveryBinding(restored, f.host), { source: 'Fixture verified checkpoint state', reconciled: true, failureEvidence: [] }); f.host.grants = [];
  assert.equal(nextAction(restored, f.host).action, 'permission_blocked');
});

test('A failed or unknown test is not reusable; new relevant coverage triggers investigation', t => {
  const f = setup(t); const e = f.runTest(); e.exit_code = 2; f.host.trustedEvidence.add(digest(e));
  assert.equal(evidenceValidity(e, f.host).status, 'unknown');
  e.result = 'fail'; f.host.trustedEvidence.add(digest(e)); assert.equal(validationPlan([e], f.host)[0].action, 'rerun');
});

test('Permission preflight rejects symlink targets even with a matching path grant', t => {
  const f = setup(t); symlinkSync('/tmp', path.join(f.root, 'escape'));
  f.host.requests.task.paths = ['escape/file'];
  for (const grant of f.host.grants) grant.paths = ['escape/file'];
  assert.equal(nextAction(f.task, f.host).reason, 'unsafe_path');
});

test('Changed goal/acceptance cannot inherit old stage or acceptance claims', t => {
  const f = setup(t); const a = advance(f.task, f.host);
  f.complete(a, { claims: ['stage:task', 'acceptance:behavior'] });
  assert.equal(nextAction(f.task, f.host).action, 'complete');
  f.task.goal = 'A different outcome'; assert.notEqual(nextAction(f.task, f.host).action, 'complete');
});

test('Review basis binds actual files, acceptance and baseline; context matches its schema', t => {
  const f = setup(t); const before = reviewBinding(f.root, f.task, 'base-commit', ['src', 'tests']);
  writeFileSync(path.join(f.root, 'tests/extra.mjs'), 'export {};');
  assert.notEqual(reviewBinding(f.root, f.task, 'base-commit', ['src', 'tests']), before);
  const schema = JSON.parse(readFileSync('schemas/task-context.schema.json', 'utf8'));
  assert.deepEqual(validateSchema(f.task, schema), []);
  assert.ok(validateSchema({ ...f.task, workflow_id: 42 }, schema).length);
  f.task.steps.task.attempts = -1;
  assert.ok(validateSchema(f.task, schema).length);
});

test('Production completion cannot substitute self-reported acceptance for actual verification', t => {
  const f = setup(t, { skill_id: 'safe-fix-implementation' }); const a = advance(f.task, f.host);
  f.complete(a, { claims: ['stage:task', 'acceptance:behavior'] });
  const next = nextAction(f.task, f.host);
  assert.equal(next.action, 'evidence_insufficient');
  assert.ok(next.missing.some(r => r.claim === 'behavior-validation'));
});

test('Distribution ships the same standalone coordinator without a pre-existing dist directory', async t => {
  const f = setup(t); const projectRoot = process.cwd();
  cpSync(path.join(projectRoot, 'packs'), path.join(f.root, 'packs'), { recursive: true });
  for (const target of ['claude-code-en', 'cursor-en', 'generic-en']) {
    const built = spawnSync(process.execPath, [path.join(projectRoot, 'tools/build-skills.mjs'), '--target', target], { cwd: f.root, encoding: 'utf8' });
    assert.equal(built.status, 0, built.stderr);
  }
  const { syncRepoDoctorPlugin } = await import('../../tools/sync-repo-doctor-plugin.mjs');
  syncRepoDoctorPlugin({ root: f.root, pluginRoot: path.join(f.root, 'plugins/repo-doctor'), log: false });
  const source = readFileSync('packs/engineering/repo-doctor/references/workflow-coordination.mjs');
  for (const file of [
    'skills/repo-doctor-router/references/workflow-coordination.mjs',
    'plugins/repo-doctor/skills/repo-doctor-router/references/workflow-coordination.mjs',
    'dist/claude-code-en/.claude/skills/repo-doctor-router/references/workflow-coordination.mjs',
    'dist/cursor-en/.cursor/rules/references/workflow-coordination.mjs',
    'dist/generic-en/references/workflow-coordination.mjs',
  ]) assert.deepEqual(readFileSync(path.join(f.root, file)), source, file);
});

test('An explicit release-preparation request cannot skip its release gate', t => {
  const f = setup(t, { workflow_id: 'release-preparation' }); f.pump('release-check');
  f.setCondition('candidate_known', false);
  assert.equal(nextAction(f.task, f.host).action, 'evidence_insufficient');
  assert.match(nextAction(f.task, f.host).reason, /required_condition_false/);
});

test('Audited retry, interrupted skip, stale checkpoint, scope and evidence regressions remain closed', async () => {
  const { auditCoordination } = await import('../../tools/audit-workflow-coordination.mjs');
  const audit = auditCoordination(); assert.equal(audit.findings.length, 6);
  assert.deepEqual(audit.findings.filter(f => !f.passed), []);
});

test('Read-only conditional modes need no writes, while narrower mode rules remain mandatory', t => {
  const f = setup(t, { skill_id: 'requirements-clarification' });
  f.host.requests.task = { mode: 'fast', capabilities: ['read_files'], paths: ['README.md'] };
  f.host.grants = f.host.grants.filter(g => g.capability === 'read_files');
  assert.equal(nextAction(f.task, f.host).reason, 'skill_scope_not_verified');
  f.host.skillChecks.task = { source: 'Actual body read: fast is read-only', allowed: true, request_binding: digest(f.host.requests.task), skill_binding: digest(inventory.get('requirements-clarification')) };
  assert.equal(nextAction(f.task, f.host).action, 'execute');
  f.host.requests.task.mode = 'documented';
  assert.equal(nextAction(f.task, f.host).reason, 'skill_scope_not_verified');
});

test('Recovery approval cannot be reused for another import of the same pending checkpoint', t => {
  const f = setup(t); const checkpoint = encodeTask(f.task);
  const first = restoreTask(checkpoint, registry, inventory);
  f.host.recoveryChecks.set(recoveryBinding(first, f.host), { source: 'Workspace and attempt ledger inspected', reconciled: true, failureEvidence: [] });
  f.host.recoveredExecutionChecks = new Map([[recoveredExecutionBinding(first,'task',f.host),{source:'Fixture verified no earlier execution',disposition:'not_executed'}]]);
  assert.equal(nextAction(first, f.host).action, 'execute');
  const second = restoreTask(checkpoint, registry, inventory);
  assert.equal(nextAction(second, f.host).reason, 'recovered_execution_state_needs_reconciliation');
});

test('Failed-write reconciliation must name the current attempt and scope', t => {
  const f = setup(t); advance(f.task, f.host);
  const first = { execution_attempt: 1, execution_nonce: f.task.steps.task.execution_nonce };
  finishStep(f.task, 'task', [], f.host, 'partial write');
  const old = reconciliationBinding(f.task, 'task', f.host);
  f.host.reconciled = new Set([old]);
  reopen(f.task, 'task', f.host, { reason: 'first failure inspected', source: 'host', safeToRetry: true });
  advance(f.task, f.host);
  assert.throws(() => finishStep(f.task, 'task', [], f.host, 'late failure', first), /current-attempt/);
  assert.throws(() => finishStep(f.task, 'task', [], f.host, 'unbound failure'), /current-attempt/);
  assert.equal(nextAction(f.task, f.host).reason, 'inflight_operation_needs_reconciliation');
  finishStep(f.task, 'task', [], f.host, 'second partial write',
    { execution_attempt: 2, execution_nonce: f.task.steps.task.execution_nonce });
  assert.throws(() => reopen(f.task, 'task', f.host, { reason: 'retry', source: 'host', safeToRetry: true }), /reconciled/);
});

test('Learning a missing external value does not resolve a failed check before a dependent stage or delivery', t => {
  for (const atDelivery of [false, true]) {
    const f = setup(t, { workflow_id: 'feature-delivery' });
    f.setCondition('material_decisions_open', false);
    f.setCondition('test_changes_required', false);
    f.setCondition('test_changes_authorized', false);
    f.setCondition('candidate_available', false);
    f.runTest();
    f.pump(atDelivery ? null : 'implementation');
    const next = nextAction(f.task, f.host);
    assert.equal(next.action, atDelivery ? 'complete' : 'execute');
    const receipt = { kind: 'test', command: 'fixture check', cwd: '.', external_dependencies: ['service'] };
    f.host.environment.service = null;
    const failed = f.evidence('missing-service-failure', [], { ...receipt, result: 'fail', exit_code: 1 });
    failed.recorded_at = '2025-01-01T00:00:00.000Z';
    f.host.trustedEvidence.add(digest(failed));
    f.host.environment.service = 'service-v1';
    const assertBlocked = failure => {
      const decision = nextAction(f.task, f.host);
      assert.equal(decision.reason, 'unresolved_current_test_failure');
      assert.equal(decision.evidence_id, failure.id);
    };
    assertBlocked(failed);
    assert.equal(nextAction(f.task, f.host).action, 'evidence_insufficient');
    if (!atDelivery) {
      f.host.verificationDeferral = { active: true, source: 'fixture user instruction' };
      assert.equal(validationPlan([failed], f.host)[0].action, 'investigate');
      f.host.verificationDeferral = null;
    }
    const retry = f.evidence('retry-failure', [], { ...receipt, result: 'fail', exit_code: 1 });
    f.host.failureResolutions = new Map([[digest(failed), { source: 'host investigated', replacement: retry.id }]]);
    assertBlocked(failed);
    f.host.environment.service = 'service-v2';
    assert.equal(evidenceValidity(retry, f.host).status, 'stale');
    assertBlocked(failed);
    const pass = f.evidence('retry-pass', [], { ...receipt, exit_code: 0 });
    assertBlocked(failed);
    f.host.failureResolutions.set(digest(failed), { source: 'host investigated and reran', replacement: pass.id });
    assert.equal(nextAction(f.task, f.host).action, next.action);
    assert.equal(validationPlan([pass], f.host)[0].action, 'reuse');
    f.host.environment.service = 'service-v3';
    assert.equal(validationPlan([pass], f.host)[0].action, 'rerun');
    assertBlocked(failed);
  }
});

test('Historical failures become stale; unobserved results require investigation', t => {
  const f = setup(t); const e = f.runTest();
  e.result = 'fail'; e.exit_code = 1; f.host.trustedEvidence.add(digest(e));
  assert.equal(evidenceValidity(e, f.host).status, 'failed');
  f.host.environment.node = 'changed'; assert.equal(evidenceValidity(e, f.host).status, 'stale');
  const unknown = f.evidence('unknown-status', [], { result: 'unknown' });
  assert.equal(validationPlan([unknown], f.host)[0].action, 'investigate');
});

test('Raw imported JSON cannot bypass the recovery boundary', t => {
  const f = setup(t); const raw = JSON.parse(encodeTask(f.task));
  assert.throws(() => nextAction(raw, f.host), /Untrusted Task Context/);
});

test('Stale shell-only results cannot replay a potentially effectful operation', t => {
  const f = setup(t, { skill_id: 'safe-fix-implementation' });
  f.host.requests.task = { capabilities: ['read_files', 'run_shell_commands'], paths: ['README.md'], operation: 'local fixture command', preflight: 'safe' };
  f.host.grants.push({ task_id: f.task.id, capability: 'run_shell_commands', skills: ['safe-fix-implementation'], operations: ['local fixture command'], source: 'fixture authorization' });
  f.host.skillChecks.task.request_binding = digest(f.host.requests.task);
  const a = advance(f.task, f.host); f.complete(a);
  f.host.environment.node = 'changed';
  assert.equal(nextAction(f.task, f.host).action, 'blocked');
});

test('Independent review evidence must itself match the current stage and request', t => {
  const f = setup(t, { skill_id: 'safe-code-review' }); const a = advance(f.task, f.host);
  const scopedAnalysis = f.evidence('scoped-analysis', ['stage:task'], { skill: 'safe-code-review', request_binding: digest(f.host.requests.task) });
  const oldReview = f.evidence('old-review', [], { skill: 'safe-code-review', kind: 'review', independent: true, review_basis: f.host.reviewBinding, request_binding: 'different operation' });
  assert.throws(() => finishStep(f.task, a.stage, [scopedAnalysis.id, oldReview.id], f.host), /independent review/);
});

test('A reconciled attempt can reopen for a newly authorized scope without reusing old results', t => {
  const f = setup(t); const a = advance(f.task, f.host); const old = f.complete(a);
  const previousBinding = f.task.steps.task.request_binding;
  f.host.reconciled = new Set([reconciliationBinding(f.task, 'task', f.host)]);
  reopen(f.task, 'task', f.host, { reason: 'previous operation inspected; new scope next', source: 'host', safeToRetry: true });
  f.host.requests.task.paths = ['other.txt'];
  for (const grant of f.host.grants) grant.paths = ['other.txt'];
  f.host.skillChecks.task.request_binding = digest(f.host.requests.task);
  f.host.reuse.task = [old.id];
  assert.equal(nextAction(f.task, f.host).action, 'execute');
  assert.equal(f.task.history.at(-1).previous_request_binding, previousBinding);
});

test('Portable context cannot retain injected host authority fields', t => {
  const f = setup(t); const raw = JSON.parse(encodeTask(f.task)); raw.grants = [{ capability: 'write_files' }];
  assert.throws(() => restoreTask(JSON.stringify(raw), registry, inventory), /Unexpected or missing/);
});

test('Optional applicability toggles retain completed writes instead of making them pending again', t => {
  const f = setup(t, { workflow_id: 'feature-delivery' });
  f.setCondition('material_decisions_open', false);
  f.pump('test-implementation'); const a = advance(f.task, f.host); f.complete(a);
  f.setCondition('test_changes_authorized', false); f.setCondition('candidate_available', false);
  f.runTest(); f.pump();
  assert.equal(f.task.steps['test-implementation'].status, 'completed');
  f.setCondition('test_changes_authorized', true);
  assert.notEqual(nextAction(f.task, f.host).action, 'execute');
  const e = f.task.evidence.find(e => e.id === f.task.steps['test-implementation'].evidence_ids[0]);
  writeFileSync(path.join(f.root, 'facts.txt'), 'changed');
  assert.equal(evidenceValidity(e, f.host).status, 'stale');
});

test('Reused effectful results require exact reconciliation before reopen', t => {
  const f = setup(t, { skill_id: 'safe-fix-implementation' });
  f.host.requests.task = { capabilities: ['read_files','run_shell_commands'], paths: ['README.md'], operation: 'fixture', preflight: 'safe' };
  f.host.grants.push({ task_id: f.task.id, capability: 'run_shell_commands', skills: ['safe-fix-implementation'], operations: ['fixture'], source: 'host' });
  f.host.skillChecks.task.request_binding = digest(f.host.requests.task);
  const e = f.evidence('prior-command', ['stage:task'], { skill: 'safe-fix-implementation' });
  f.host.reuse.task = [e.id]; assert.equal(advance(f.task, f.host).action, 'reuse');
  f.host.environment.node = 'changed';
  assert.equal(nextAction(f.task, f.host).action, 'blocked');
  assert.throws(() => reopen(f.task, 'task', f.host, { reason: 'retry', source: 'host' }), /reconciled/);
});

test('Replacement receipts cannot clear reconciliation of a stale completed write', t => {
  const f = setup(t); const a = advance(f.task, f.host); const old = f.complete(a, { dependencies: ['README.md'] });
  writeFileSync(path.join(f.root, 'README.md'), 'new state');
  const replacement = f.evidence('new-write-result', ['stage:task'], { skill: 'documentation-sync', dependencies: ['README.md'] });
  f.host.reuse.task = [replacement.id];
  assert.equal(evidenceValidity(old, f.host).status, 'stale');
  assert.equal(nextAction(f.task, f.host).reason, 'stale_write_result_needs_reconciliation');
});

test('A false optional condition cannot hide stale completed effects or revoked grants', t => {
  const f = setup(t, { workflow_id: 'feature-delivery' }); f.setCondition('material_decisions_open', false);
  f.pump('test-implementation'); const a = advance(f.task, f.host);
  f.complete(a, { dependencies: ['README.md'] });
  f.setCondition('test_changes_authorized', false); f.setCondition('candidate_available', false);
  writeFileSync(path.join(f.root, 'README.md'), 'changed after implementation');
  assert.equal(nextAction(f.task, f.host).stage, 'test-implementation');
  assert.equal(nextAction(f.task, f.host).reason, 'stale_write_result_needs_reconciliation');
  f.host.grants = f.host.grants.filter(g => !g.skills.includes('safe-test-implementation'));
  assert.equal(nextAction(f.task, f.host).action, 'permission_blocked');
});

test('Unknown, missing and stale stop evidence require investigation', t => {
  const f = setup(t, { workflow_id: 'feature-delivery' });
  delete f.host.conditions.no_verified_skill;
  assert.equal(nextAction(f.task, f.host).reason, 'stop_condition_unknown:no_verified_skill');
  f.setCondition('no_verified_skill', false);
  f.host.trustedEvidence.clear();
  assert.equal(nextAction(f.task, f.host).action, 'evidence_insufficient');
});

test('Shell-only risk operations cannot bypass specialist pre-operation checks', t => {
  const f = setup(t, { skill_id: 'safe-fix-implementation' });
  f.host.requests.task = { capabilities: ['read_files','run_shell_commands'], paths: ['README.md'], operation: 'local edit', preflight: 'safe' };
  f.host.grants.push({ task_id: f.task.id, capability: 'run_shell_commands', skills: ['safe-fix-implementation'], operations: ['local edit'], source: 'fixture' });
  f.host.skillChecks.task.request_binding = digest(f.host.requests.task); f.host.risks = ['security'];
  assert.equal(nextAction(f.task, f.host).action, 'risk_check');
});

test('A current failed command cannot be masked by a valid pass without investigated resolution', t => {
  const f = setup(t, { skill_id: 'safe-fix-implementation' }); const a = advance(f.task, f.host); f.complete(a); const green = f.runTest();
  const failed = { ...green, id: 'later-failure', result: 'fail', exit_code: 1 };
  f.task.evidence.push(failed); f.host.trustedEvidence.add(digest(failed));
  assert.equal(nextAction(f.task, f.host).action, 'validation_failed');
  const rerun = f.runTest();
  f.host.failureResolutions = new Map([[digest(failed), { source: 'Host inspected environmental flake and observed rerun', replacement: rerun.id }]]);
  assert.equal(nextAction(f.task, f.host).action, 'complete');
});

test('An investigated failure cannot be cleared using a pass predating the failure', t => {
  const f = setup(t, { skill_id: 'safe-fix-implementation' }); const a = advance(f.task, f.host); f.complete(a); const green = f.runTest();
  const failed = { ...green, id: 'new-failure', result: 'fail', exit_code: 1, recorded_at: new Date(Date.parse(green.recorded_at) + 1000).toISOString() };
  f.task.evidence.push(failed); f.host.trustedEvidence.add(digest(failed));
  f.host.failureResolutions = new Map([[digest(failed), { source: 'Attempted old-pass reuse', replacement: green.id }]]);
  assert.equal(nextAction(f.task, f.host).action, 'validation_failed');
});

test('Unresolved failed verification blocks dependent execution until an explicit repair path exists', t => {
  const f = setup(t, { skill_id: 'safe-fix-implementation' }); const green = f.runTest();
  const failed = { ...green, id: 'current-failure', result: 'fail', exit_code: 1 };
  f.task.evidence.push(failed); f.host.trustedEvidence.add(digest(failed));
  assert.equal(nextAction(f.task, f.host).action, 'validation_failed');
  f.host.failureRepairs = new Map([[digest(failed), { source: 'Authorized targeted repair', stages: { task: digest(f.host.requests.task) } }]]);
  assert.equal(nextAction(f.task, f.host).action, 'execute');
});

test('Missing environment information cannot erase an attested failure before execution or delivery', t => {
  for (const completed of [false, true]) {
    const f = setup(t);
    if (completed) {
      const action = advance(f.task, f.host);
      f.complete(action, { claims: ['stage:task', 'acceptance:behavior'] });
      assert.equal(nextAction(f.task, f.host).action, 'complete');
    }
    f.host.environment.testRuntime = 'original';
    const failed = f.evidence('observed-failure', [], {
      kind: 'test', command: 'synthetic observed check', cwd: '.', exit_code: 1, result: 'fail',
    });
    assert.equal(nextAction(f.task, f.host).action, 'validation_failed');
    delete f.host.environment.testRuntime;
    assert.equal(evidenceValidity(failed, f.host).status, 'unknown');
    assert.equal(nextAction(f.task, f.host).action, 'evidence_insufficient');
    f.host.environment.testRuntime = 'original';
    assert.equal(nextAction(f.task, f.host).action, 'validation_failed');
    f.host.environment.testRuntime = 'changed';
    assert.equal(evidenceValidity(failed, f.host).status, 'stale');
    assert.equal(nextAction(f.task, f.host).action, completed ? 'complete' : 'execute');
  }
});

test('Completion rejects a previous execution attempt while explicit reuse remains available', t => {
  const f = setup(t);
  const first = advance(f.task, f.host);
  const old = f.complete(first, { claims: ['stage:task', 'acceptance:behavior'] });
  f.host.reconciled = new Set([reconciliationBinding(f.task, 'task', f.host)]);
  reopen(f.task, 'task', f.host, { reason: 'Retry inspected operation', source: 'host', safeToRetry: true });
  advance(f.task, f.host);
  assert.equal(f.task.steps.task.attempts, 2);
  assert.throws(() => finishStep(f.task, 'task', [], f.host, 'late failure',
    { execution_attempt: old.execution_attempt, execution_nonce: old.execution_nonce }), /current-attempt/);
  assert.throws(() => finishStep(f.task, 'task', [old.id], f.host), /current-attempt/);
  f.complete({ stage: 'task', skill: 'documentation-sync' }, { claims: ['stage:task', 'acceptance:behavior'] });
  assert.equal(nextAction(f.task, f.host).action, 'complete');
  f.host.reconciled = new Set([reconciliationBinding(f.task, 'task', f.host)]);
  reopen(f.task, 'task', f.host, { reason: 'Reuse verified existing result', source: 'host', safeToRetry: true });
  f.host.reuse.task = [old.id];
  assert.equal(advance(f.task, f.host).action, 'reuse');
});

test('Demonstrated dependency or environment changes take precedence over unknown inputs', t => {
  const f = setup(t);
  f.host.environment.extra = 'original';
  const receipt = f.runTest();
  delete f.host.environment.node;
  f.host.environment.extra = 'changed';
  assert.equal(evidenceValidity(receipt, f.host).status, 'stale');
  f.host.environment.extra = 'original';
  assert.equal(evidenceValidity(receipt, f.host).status, 'unknown');
  writeFileSync(path.join(f.root, 'lock.json'), '{"changed":true}');
  assert.equal(evidenceValidity(receipt, f.host).status, 'stale');
});

test('Intent changes cannot erase an attested test failure before execution or delivery', t => {
  for (const completed of [false, true]) {
    for (const field of ['decisions', 'acceptance']) {
      const f = setup(t);
      if (completed) {
        const action = advance(f.task, f.host);
        f.complete(action, { claims: ['stage:task', 'acceptance:behavior'] });
      }
      const failed = f.evidence('observed-failure', [], {
        kind: 'test', command: 'synthetic observed check', cwd: '.', exit_code: 1, result: 'fail',
      });
      assert.equal(nextAction(f.task, f.host).action, 'validation_failed');
      f.task[field].push(field === 'decisions' ? { decision: 'Updated intent', source: 'host' } : 'additional-acceptance');
      if (completed) {
        const updated = f.evidence('updated-result', ['stage:task', ...f.task.acceptance.map(id => `acceptance:${id}`)], { skill: 'documentation-sync' });
        f.task.steps.task.evidence_ids = [updated.id];
      }
      assert.equal(evidenceValidity(failed, f.host).status, 'failed');
      assert.equal(nextAction(f.task, f.host).action, 'validation_failed');
    }
  }
});

test('Restoring an older checkpoint preserves subsequent attested failures before execution and delivery', t => {
  for (const atDelivery of [false, true]) {
    const f = setup(t);
    if (atDelivery) f.complete(advance(f.task, f.host), { claims: ['stage:task', 'acceptance:behavior'] });
    const checkpoint = encodeTask(f.task);
    const receipt = { kind: 'test', command: 'fixture check', cwd: '.', dependencies: ['README.md'] };
    const failed = f.evidence('post-checkpoint-failure', [], { ...receipt, result: 'fail', exit_code: 1 });
    failed.recorded_at = '2025-01-01T00:00:00.000Z';
    f.host.trustedEvidence.add(digest(failed));
    const restore = saved => {
      const task = restoreTask(saved, registry, inventory);
      const binding = recoveryBinding(task, f.host);
      f.host.recoveryChecks.set(binding, { source: 'checked effects only', reconciled: true });
      assert.equal(nextAction(task, f.host).reason, 'recovered_failure_history_unverified');
      const check = f.host.recoveryChecks.get(binding);
      check.failureEvidence = [{ ...failed, id: 'unattested' }];
      assert.equal(nextAction(task, f.host).reason, 'recovered_failure_history_unverified');
      check.failureEvidence = [failed];
      if (atDelivery) {
        f.host.reuse.task = task.steps.task.evidence_ids;
        if (task.steps.task.status === 'completed') assert.equal(advance(task, f.host).action, 'reuse');
      } else {
        f.host.recoveredExecutionChecks = new Map([[recoveredExecutionBinding(task, 'task', f.host),
          { source: 'checked actual attempts', disposition: 'not_executed' }]]);
      }
      const decision = advance(task, f.host);
      assert.equal(decision.action, 'validation_failed');
      assert.equal(decision.evidence_id, failed.id);
      return task;
    };
    const task = restore(encodeTask(restore(checkpoint)));
    const retry = f.evidence('post-restore-failure', [], { ...receipt, result: 'fail', exit_code: 1 });
    retry.recorded_at = '2025-01-02T00:00:00.000Z';
    f.host.trustedEvidence.add(digest(retry));
    task.evidence.push(retry);
    f.host.failureResolutions = new Map([[digest(failed), { source: 'observed rerun', replacement: retry.id }]]);
    assert.equal(nextAction(task, f.host).action, 'validation_failed');
    const pass = f.evidence('post-restore-pass', [], { ...receipt, exit_code: 0 });
    task.evidence.push(pass);
    f.host.failureResolutions.set(digest(failed), { source: 'verified later pass', replacement: pass.id });
    assert.equal(nextAction(task, f.host).evidence_id, retry.id);
    f.host.failureResolutions.set(digest(retry), { source: 'verified later pass', replacement: pass.id });
    assert.equal(nextAction(task, f.host).action, atDelivery ? 'complete' : 'execute');
  }
});

test('An explicit rerun can resolve missing and reordered external observations', t => {
  const f = setup(t);
  const receipt = { kind: 'test', command: 'fixture check', cwd: '.', external_dependencies: ['service'] };
  f.host.environment = {};
  const failed = f.evidence('missing-environment', [], { ...receipt, result: 'fail', exit_code: 1, dependencies: ['README.md', 'facts.txt'] });
  failed.recorded_at = '2025-01-01T00:00:00.000Z';
  f.host.trustedEvidence.add(digest(failed));
  f.host.environment = { service: { version: 1, ports: [1000, 2000] } };
  f.host.environment.platform = process.platform;
  const pass = f.evidence('observed-environment', [], { ...receipt, exit_code: 0, dependencies: ['facts.txt', 'README.md'] });
  f.host.environment.service = { ports: [1000, 2000], version: 1 };
  assert.equal(nextAction(f.task, f.host).action, 'evidence_insufficient');
  f.host.failureResolutions = new Map([[digest(failed), { source: 'host investigated', replacement: pass.id }]]);
  assert.equal(nextAction(f.task, f.host).action, 'execute');
  assert.equal(validationPlan([pass], f.host)[0].action, 'reuse');
  f.host.environment.service.version++;
  assert.equal(validationPlan([pass], f.host)[0].action, 'rerun');
  assert.equal(nextAction(f.task, f.host).action, 'evidence_insufficient');
});

test('Observed historical effects invalidate a prior no-execution disposition after reopen', t => {
  const f = setup(t);
  const restored = restoreTask(encodeTask(f.task), registry, inventory);
  f.host.recoveryChecks.set(recoveryBinding(restored, f.host), {
    source: 'host inspected recovery history', reconciled: true, failureEvidence: [],
  });
  f.host.recoveredExecutionChecks = new Map([[recoveredExecutionBinding(restored, 'task', f.host),
    { source: 'initial finding', disposition: 'not_executed' }]]);
  assert.equal(nextAction(restored, f.host).action, 'execute');
  const receipt = f.complete(advance(f.task, f.host), { claims: ['stage:task', 'acceptance:behavior'] });
  restored.evidence.push(receipt);
  f.host.reuse.task = [receipt.id];
  const reuse = advance(restored, f.host);
  assert.equal(reuse.action, 'reuse');
  reuse.evidence_ids[0] = 'modified return';
  restored.next_actions[0].evidence_ids[0] = 'modified context action';
  assert.deepEqual(restored.steps.task.evidence_ids, [receipt.id]);
  assert.deepEqual(f.host.reuse.task, [receipt.id]);
  f.host.reconciled = new Set([reconciliationBinding(restored, 'task', f.host)]);
  reopen(restored, 'task', f.host, { reason: 'inspected and requested retry', source: 'host', safeToRetry: true });
  delete f.host.reuse.task;
  assert.equal(nextAction(restored, f.host).reason, 'recovered_execution_needs_explicit_disposition');
  f.host.recoveredExecutionChecks.set(recoveredExecutionBinding(restored, 'task', f.host),
    { source: 'current reconciliation', disposition: 'safe_retry' });
  assert.equal(nextAction(restored, f.host).reason, 'recovered_execution_needs_explicit_disposition');
  f.host.reconciled.add(reconciliationBinding(restored, 'task', f.host));
  assert.equal(nextAction(restored, f.host).action, 'execute');
});

test('Recovery authority and in-flight callbacks stay within the observed worktree', t => {
  const f = setup(t);
  const other = setup(t);
  const restored = restoreTask(encodeTask(f.task), registry, inventory);
  const binding = recoveryBinding(restored, f.host);
  f.host.recoveryChecks.set(binding, { source: 'checked original history', reconciled: true, failureEvidence: [] });
  f.host.recoveredExecutionChecks = new Map([[recoveredExecutionBinding(restored, 'task', f.host),
    { source: 'checked original attempts', disposition: 'not_executed' }]]);
  const reconcile = reconciliationBinding(restored, 'task', f.host);
  f.host.root = other.root;
  assert.notEqual(reconciliationBinding(restored, 'task', f.host), reconcile);
  assert.equal(nextAction(restored, f.host).reason, 'recovered_execution_state_needs_reconciliation');
  f.host.recoveryChecks.set(recoveryBinding(restored, f.host), { source: 'checked other history', reconciled: true, failureEvidence: [] });
  assert.equal(nextAction(restored, f.host).reason, 'recovered_execution_needs_explicit_disposition');
  f.host.root = f.root;
  assert.equal(advance(restored, f.host).action, 'execute');
  const step = restored.steps.task;
  f.host.root = other.root;
  assert.throws(() => finishStep(restored, 'task', [], f.host, 'mismatched worktree',
    { execution_attempt: step.attempts, execution_nonce: step.execution_nonce }), /current-attempt/);
  assert.equal(step.status, 'running');
});

test('Retry reconciliation for an interrupted write cannot reopen another import', t => {
  const f = setup(t);
  assert.equal(advance(f.task, f.host).action, 'execute');
  const saved = encodeTask(f.task);
  const first = restoreTask(saved, registry, inventory);
  const second = restoreTask(saved, registry, inventory);
  const retry = { reason: 'inspected interrupted write', source: 'fixture host', safeToRetry: true };
  f.host.reconciled = new Set([reconciliationBinding(first, 'task', f.host)]);
  assert.throws(() => reopen(second, 'task', f.host, retry), /reconciled/);
  assert.equal(second.steps.task.status, 'interrupted');
  f.host.recoveryChecks.set(recoveryBinding(first, f.host), {
    source: 'Host verified original attempt', reconciled: true, failureEvidence: [],
    originalProjectBindings: { task: digest(realpathSync(f.root)) },
  });
  reopen(first, 'task', f.host, retry);
  assert.equal(first.steps.task.status, 'pending');
});

test('Recovery only imports out-of-intent failures confirmed in the current task history', t => {
  const f = setup(t);
  const failure = f.evidence('attested-failure', [], { kind: 'test', result: 'fail', command: 'fixture check', cwd: '.', exit_code: 1 });
  const checkpoint = JSON.parse(encodeTask(f.task));
  checkpoint.id = 'other-task';
  const restored = restoreTask(JSON.stringify(checkpoint), registry, inventory);
  const prepare = (task, failureEvidence) => {
    f.host.recoveryChecks.set(recoveryBinding(task, f.host), { source: 'inspected task history', reconciled: true, failureEvidence });
    f.host.recoveredExecutionChecks = new Map([[recoveredExecutionBinding(task, 'task', f.host),
      { source: 'inspected write history', disposition: 'not_executed' }]]);
  };
  f.host.grants = f.host.grants.map(grant => ({ ...grant, task_id: checkpoint.id }));
  prepare(restored, []);
  assert.equal(nextAction(restored, f.host).action, 'execute');
  f.host.grants = f.host.grants.map(grant => ({ ...grant, task_id: f.task.id }));
  checkpoint.id = f.task.id;
  checkpoint.goal = 'Updated intent for the same task';
  const updated = restoreTask(JSON.stringify(checkpoint), registry, inventory);
  prepare(updated, [failure]);
  assert.equal(advance(updated, f.host).action, 'validation_failed');
  assert.equal(nextAction(updated, f.host).evidence_id, failure.id);
});

test('An authorized verification operation requires a matching successful command receipt', t => {
  const f = setup(t, { skill_id: 'safe-test-implementation' });
  const request = f.host.requests.task;
  request.capabilities.push('run_shell_commands');
  request.operation = 'node tests/main.mjs';
  request.preflight = 'safe';
  request.verification = true;
  f.host.grants.push({ task_id: f.task.id, capability: 'run_shell_commands', skills: ['safe-test-implementation'], operations: [request.operation], source: 'fixture' });
  f.host.skillChecks.task.request_binding = digest(request);
  assert.equal(advance(f.task, f.host).action, 'execute');
  const receipt = { skill: 'safe-test-implementation', dependencies: ['tests/main.mjs'] };
  const analysis = f.evidence('analysis-only', ['stage:task'], receipt);
  assert.throws(() => finishStep(f.task, 'task', [analysis.id], f.host), /current-attempt evidence/);
  const success = spawnSync(process.execPath, ['tests/main.mjs'], { cwd: f.root, encoding: 'utf8' });
  assert.equal(success.status, 0);
  const observed = f.evidence('verification-run', ['stage:task', 'acceptance:behavior', 'behavior-validation'],
    { ...receipt, kind: 'test', command: request.operation, cwd: '.', exit_code: success.status });
  finishStep(f.task, 'task', [observed.id], f.host);
  assert.equal(nextAction(f.task, f.host).action, 'complete');
});

test('Acceptance and risk claims cannot cross an authorized operation scope change', t => {
  const f = setup(t); const a = advance(f.task, f.host); const prior = f.complete(a, { claims: ['stage:task','acceptance:behavior'] });
  assert.equal(nextAction(f.task, f.host).action, 'complete');
  f.host.reconciled = new Set([reconciliationBinding(f.task, 'task', f.host)]);
  reopen(f.task, 'task', f.host, { reason: 'Scope A inspected before scope B', source: 'host', safeToRetry: true });
  f.host.requests.task.paths = ['other.txt']; for (const grant of f.host.grants) grant.paths = ['other.txt'];
  f.host.skillChecks.task.request_binding = digest(f.host.requests.task);
  const b = advance(f.task, f.host); f.complete(b);
  assert.equal(evidenceValidity(prior, f.host).status, 'valid');
  assert.equal(nextAction(f.task, f.host).reason, 'delivery_not_proven');
});


test('Deferred verification blocks command dispatch while independent edits remain available', t => {
  const f = setup(t, {skill_id:'safe-test-implementation'});
  f.host.verificationDeferral = {active:true,source:'User requested final batch validation',pending:['behavior check']};
  assert.equal(nextAction(f.task,f.host).action,'execute');
  const request = f.host.requests.task;
  request.capabilities.push('run_shell_commands');
  request.operation = 'node tests/main.mjs';
  request.preflight = 'safe';
  f.host.grants.push({task_id:f.task.id,capability:'run_shell_commands',skills:['safe-test-implementation'],operations:[request.operation],source:'fixture authorized command'});
  function refreshScope() {
    f.host.skillChecks.task.request_binding = digest(request);
  }
  refreshScope();
  assert.equal(nextAction(f.task,f.host).reason,'command_verification_purpose_unknown');
  request.verification = true;
  refreshScope();
  assert.equal(nextAction(f.task,f.host).reason,'verification_deferred');
  assert.equal(advance(f.task,f.host).reason,'verification_deferred');
  assert.equal(f.task.steps.task.status,'pending');
  request.verification = false;
  refreshScope();
  assert.equal(nextAction(f.task,f.host).action,'execute');
  request.verification = true;
  f.host.verificationDeferral.active = false;
  refreshScope();
  assert.equal(nextAction(f.task,f.host).action,'execute');
});

test('Restoring a pending checkpoint cannot reuse a prior attempt identity', t => {
  const f = setup(t);
  const pending = encodeTask(f.task);
  const action = advance(f.task, f.host);
  const old = f.complete(action, { claims: ['stage:task', 'acceptance:behavior'] });
  const restored = restoreTask(pending, registry, inventory);
  restored.evidence.push(old);
  f.host.recoveryChecks.set(recoveryBinding(restored, f.host), {source:'Host reconciled actual prior effects',reconciled:true, failureEvidence: []});
  f.host.reconciled = new Set([reconciliationBinding(restored,'task',f.host)]);
  f.host.recoveredExecutionChecks = new Map([[recoveredExecutionBinding(restored,'task',f.host),{source:'Fixture explicitly authorizes inspected safe retry',disposition:'safe_retry'}]]);
  assert.equal(advance(restored, f.host).action,'execute');
  assert.equal(restored.steps.task.attempts,1);
  assert.notEqual(restored.steps.task.execution_nonce,old.execution_nonce);
  assert.throws(() => finishStep(restored, 'task', [], f.host, 'unbound pre-restore failure'), /current-attempt/);
  assert.throws(()=>finishStep(restored,'task',[old.id],f.host),/current-attempt/);
});

test('Imported completed stages reject old receipts and require explicit historical reuse', t => {
  const f = setup(t);
  const first = advance(f.task,f.host);
  const old = f.complete(first,{claims:['stage:task','acceptance:behavior']});
  f.host.reconciled = new Set([reconciliationBinding(f.task,'task',f.host)]);
  reopen(f.task,'task',f.host,{reason:'Retry current operation',source:'host',safeToRetry:true});
  advance(f.task,f.host);
  f.complete({stage:'task',skill:'documentation-sync'},{claims:['stage:task','acceptance:behavior']});
  const tampered = JSON.parse(encodeTask(f.task));
  tampered.steps.task.evidence_ids=[old.id];
  const restored = restoreTask(JSON.stringify(tampered),registry,inventory);
  f.host.recoveryChecks.set(recoveryBinding(restored,f.host),{source:'Host checked recovered effects', originalProjectBindings: { task: digest(realpathSync(f.root)) },reconciled:true, failureEvidence: []});
  assert.notEqual(nextAction(restored,f.host).action,'complete');
  f.host.reconciled = new Set([reconciliationBinding(restored,'task',f.host)]);
  reopen(restored,'task',f.host,{reason:'Explicitly reuse historical verified result',source:'host',safeToRetry:true});
  f.host.reuse.task=[old.id];
  assert.equal(advance(restored,f.host).action,'reuse');
  assert.equal(nextAction(restored,f.host).action,'complete');
});

test('Known dependency changes outrank absent environment metadata', t => {
  const f=setup(t);
  const failed=f.evidence('historical-failure',[],{kind:'test',command:'synthetic check',cwd:'.',exit_code:1,result:'fail'});
  failed.environment={};
  f.host.trustedEvidence.add(digest(failed));
  assert.equal(evidenceValidity(failed,f.host).status,'unknown');
  writeFileSync(path.join(f.root,'facts.txt'),'demonstrably changed');
  assert.equal(evidenceValidity(failed,f.host).status,'stale');
});

test('Reused receipts cannot fall back to execution identity after host reuse is withdrawn', t => {
  const f=setup(t);
  const action=advance(f.task,f.host);
  const receipt=f.complete(action,{claims:['stage:task','acceptance:behavior']});
  f.host.reconciled=new Set([reconciliationBinding(f.task,'task',f.host)]);
  reopen(f.task,'task',f.host,{reason:'Explicitly reuse completed result',source:'host',safeToRetry:true});
  f.host.reuse.task=[receipt.id];
  assert.equal(advance(f.task,f.host).action,'reuse');
  assert.equal(nextAction(f.task,f.host).action,'complete');
  const restored=restoreTask(encodeTask(f.task),registry,inventory);
  f.host.recoveryChecks.set(recoveryBinding(restored,f.host),{source:'Host reconciled actual prior state',reconciled:true, failureEvidence: []});
  delete f.host.reuse.task;
  assert.notEqual(nextAction(restored,f.host).action,'complete');
});

test('Old pending checkpoint requires an explicit per-operation disposition', t => {
  const f=setup(t);const checkpoint=encodeTask(f.task);
  const action=advance(f.task,f.host);f.complete(action,{claims:['stage:task','acceptance:behavior']});
  const restored=restoreTask(checkpoint,registry,inventory);
  f.host.recoveryChecks.set(recoveryBinding(restored,f.host),{source:'Host observed prior completed effect',reconciled:true, failureEvidence: []});
  assert.equal(nextAction(restored,f.host).reason,'recovered_execution_needs_explicit_disposition');
  f.host.recoveredExecutionChecks=new Map([[recoveredExecutionBinding(restored,'task',f.host),{source:'Already completed',disposition:'completed'}]]);
  assert.equal(nextAction(restored,f.host).reason,'recovered_execution_needs_explicit_disposition');
});

test('Malformed test receipts become stale when a known dependency changes', t => {
  const f=setup(t);const receipt=f.evidence('malformed-failure',[],{kind:'test',result:'fail',command:'check',cwd:'.'});
  assert.equal(evidenceValidity(receipt,f.host).status,'unknown');
  writeFileSync(path.join(f.root,'facts.txt'),'changed input');
  assert.equal(evidenceValidity(receipt,f.host).status,'stale');
});

test('Imported attempt count and nonce cannot impersonate runtime execution authority', t => {
  const f=setup(t);
  const first=advance(f.task,f.host);
  const old=f.complete(first,{claims:['stage:task','acceptance:behavior']});
  f.host.reconciled=new Set([reconciliationBinding(f.task,'task',f.host)]);
  reopen(f.task,'task',f.host,{reason:'Second observed attempt',source:'host',safeToRetry:true});
  advance(f.task,f.host);
  f.complete({stage:'task',skill:'documentation-sync'},{claims:['stage:task','acceptance:behavior']});
  const raw=JSON.parse(encodeTask(f.task));
  raw.steps.task.attempts=old.execution_attempt;
  raw.steps.task.execution_nonce=old.execution_nonce;
  raw.steps.task.evidence_ids=[old.id];
  const restored=restoreTask(JSON.stringify(raw),registry,inventory);
  f.host.recoveryChecks.set(recoveryBinding(restored,f.host),{source:'Host inspected recovered state',reconciled:true, failureEvidence: []});
  assert.notEqual(nextAction(restored,f.host).action,'complete');
  f.host.reuse.task=[old.id];
  assert.equal(advance(restored,f.host).action,'reuse');
  assert.equal(nextAction(restored,f.host).action,'complete');
});

test('A false optional condition cannot authorize imported historical completion', t => {
  const f=setup(t,{workflow_id:'feature-delivery'});
  f.pump('impact');
  const restored=restoreTask(encodeTask(f.task),registry,inventory);
  f.host.recoveryChecks.set(recoveryBinding(restored,f.host),{source:'Host inspected prior read-only phases',reconciled:true, failureEvidence: []});
  f.setCondition('material_decisions_open',false);
  f.host.reuse.route=[...restored.steps.route.evidence_ids];
  assert.equal(advance(restored,f.host).action,'reuse');
  const decision=nextAction(restored,f.host);
  assert.equal(decision.stage,'clarification');
  assert.equal(decision.reason,'historical_stage_requires_explicit_reuse');
  f.host.reuse.clarification=[...restored.steps.clarification.evidence_ids];
  assert.equal(advance(restored,f.host).action,'reuse');
});

test('A live optional stage can reuse an authorized historical result instead of skipping it', t => {
  const f = setup(t, { workflow_id: 'feature-delivery' });
  f.pump('test-implementation');
  const action = advance(f.task, f.host);
  assert.equal(action.stage, 'test-implementation');
  const historical = f.complete(action);
  f.host.reconciled = new Set([reconciliationBinding(f.task, action.stage, f.host)]);
  reopen(f.task, action.stage, f.host, { reason: 'reconsider tests', source: 'fixture', safeToRetry: true });
  f.setCondition('test_changes_authorized', false);
  assert.equal(nextAction(f.task, f.host).action, 'skip');
  f.host.reuse[action.stage] = [historical.id];
  assert.equal(advance(f.task, f.host).action, 'reuse');
  assert.equal(f.task.steps[action.stage].status, 'reused');
});

test('A failed optional read stage and its dependents stay blocked until explicitly reopened', t => {
  const f = setup(t, { workflow_id: 'feature-delivery' });
  f.pump('clarification');
  const action = advance(f.task, f.host);
  assert.equal(action.stage, 'clarification');
  assert.equal(action.action, 'execute');
  finishStep(f.task, action.stage, [], f.host, 'clarification did not complete');
  f.setCondition('material_decisions_open', false);
  assert.equal(advance(f.task, f.host).action, 'validation_failed');
  assert.equal(nextAction(f.task, f.host).stage, 'clarification');
  reopen(f.task, action.stage, f.host, { reason: 'scope independently confirmed', source: 'fixture host' });
  assert.equal(advance(f.task, f.host).action, 'skip');
  assert.equal(nextAction(f.task, f.host).stage, 'specification');
});

test('Delivery only recognizes a sourced verification deferral', t => {
  const f = setup(t);
  f.complete(advance(f.task, f.host), { claims: ['stage:task', 'acceptance:behavior'] });
  assert.equal(nextAction(f.task, f.host).action, 'complete');
  f.host.verificationDeferral = { active: true, pending: ['final check'] };
  assert.equal(nextAction(f.task, f.host).reason, 'verification_deferral_source_missing');
  f.host.verificationDeferral.source = 'fixture user instruction';
  assert.equal(nextAction(f.task, f.host).reason, 'verification_deferred');
});

test('Recovery cannot erase an effect by skipping a formerly pending optional stage', t => {
  const f=setup(t,{workflow_id:'feature-delivery'});
  f.pump('test-implementation');
  const checkpoint=encodeTask(f.task);
  const action=advance(f.task,f.host);
  const receipt=f.complete(action);
  const restored=restoreTask(checkpoint,registry,inventory);
  restored.evidence.push(receipt);
  f.setCondition('test_changes_authorized',false);
  f.host.recoveryChecks.set(recoveryBinding(restored,f.host),{source:'Host saw the later completed test edit',reconciled:true, failureEvidence: []});
  for(const [id,step] of Object.entries(restored.steps)) {
    if(step.status==='completed' && step.evidence_ids.length) f.host.reuse[id]=[...step.evidence_ids];
  }
  let decision;
  for(let i=0;i<20;i++) {
    decision=nextAction(restored,f.host);
    if(decision.stage==='test-implementation')break;
    assert.ok(['reuse','approve','skip'].includes(decision.action));
    advance(restored,f.host);
  }
  assert.equal(decision.reason,'recovered_skipped_effect_needs_disposition');
  f.host.reuse['test-implementation']=[receipt.id];
  assert.equal(advance(restored,f.host).action,'reuse');
});

test('A verified not-executed disposition remains valid through the skip transition', t => {
  const f=setup(t,{workflow_id:'feature-delivery'});
  f.pump('test-implementation');
  const restored=restoreTask(encodeTask(f.task),registry,inventory);
  f.setCondition('test_changes_authorized',false);
  f.host.recoveryChecks.set(recoveryBinding(restored,f.host),{source:'Host verified no later writes',reconciled:true, failureEvidence: []});
  for(const [id,step] of Object.entries(restored.steps))if(step.status==='completed'&&step.evidence_ids.length)f.host.reuse[id]=[...step.evidence_ids];
  for(let i=0;i<20;i++){const a=nextAction(restored,f.host);if(a.stage==='test-implementation')break;assert.ok(['reuse','approve','skip'].includes(a.action));advance(restored,f.host);}
  f.host.recoveredExecutionChecks=new Map([[recoveredExecutionBinding(restored,'test-implementation',f.host),{source:'Host checked actual attempt ledger: never executed',disposition:'not_executed'}]]);
  assert.equal(advance(restored,f.host).action,'skip');
  assert.notEqual(nextAction(restored,f.host).reason,'recovered_skipped_effect_needs_disposition');
});

test('Current read-only scope cannot hide earlier effects when recovery skips a stage', t => {
  const f=setup(t,{workflow_id:'feature-delivery'});
  f.pump('clarification');
  const checkpoint=encodeTask(f.task);
  const restored=restoreTask(checkpoint,registry,inventory);
  f.setCondition('material_decisions_open',false);
  f.host.recoveryChecks.set(recoveryBinding(restored,f.host),{source:'Host discovered a later historical effect under older scope',reconciled:true, failureEvidence: []});
  f.host.reuse.route=[...restored.steps.route.evidence_ids];
  assert.equal(advance(restored,f.host).action,'reuse');
  assert.equal(nextAction(restored,f.host).reason,'recovered_skipped_effect_needs_disposition');
  f.host.recoveredExecutionChecks=new Map([[recoveredExecutionBinding(restored,'clarification',f.host),{source:'Historical effect cannot be omitted',disposition:'completed'}]]);
  assert.equal(nextAction(restored,f.host).reason,'recovered_skipped_effect_needs_disposition');
});

test('Recovered execution needs a disposition even after its request becomes read-only', t => {
  const f=setup(t);const checkpoint=encodeTask(f.task);
  const first=advance(f.task,f.host);f.complete(first,{claims:['stage:task','acceptance:behavior']});
  const restored=restoreTask(checkpoint,registry,inventory);
  f.host.requests.task={capabilities:['read_files'],paths:['README.md']};
  f.host.skillChecks.task.request_binding=digest(f.host.requests.task);
  f.host.recoveryChecks.set(recoveryBinding(restored,f.host),{source:'Host saw earlier write and current narrower request',reconciled:true, failureEvidence: []});
  assert.equal(nextAction(restored,f.host).reason,'recovered_execution_needs_explicit_disposition');
});

test('attested verification remains worktree-bound and declared external state needs a current receipt', t => {
  const fixture = setup(t);
  const other = setup(t);
  const green = fixture.runTest();
  assert.deepEqual(evidenceValidity(green, { ...fixture.host, root: other.root }), {
    status: 'stale', reason: 'project_binding_changed',
  });
  const { project_binding: omitted, ...historical } = green;
  fixture.host.trustedEvidence.add(digest(historical));
  assert.equal(evidenceValidity(historical, fixture.host).reason, 'project_binding_missing');
  const unboundFailure = { ...historical, id: 'unbound-failure', result: 'fail', exit_code: 1 };
  fixture.task.evidence.push(unboundFailure);
  fixture.host.trustedEvidence.add(digest(unboundFailure));
  writeFileSync(path.join(fixture.root, 'lock.json'), '{"changed":true}');
  assert.equal(nextAction(fixture.task, fixture.host).reason, 'unresolved_current_test_failure');

  const external = fixture.evidence('external-check', [], { external_dependencies: ['fixtureService'] });
  assert.equal(evidenceValidity(external, fixture.host).reason, 'external_state_binding_missing');
  fixture.host.environment.fixtureService = 'fixture-v1';
  const observed = fixture.evidence('external-receipt', [], { external_dependencies: ['fixtureService'] });
  assert.equal(evidenceValidity(observed, fixture.host).status, 'valid');
  fixture.host.environment.fixtureService = 'fixture-v2';
  assert.equal(evidenceValidity(observed, fixture.host).status, 'stale');
  fixture.host.environment.fixtureService = null;
  assert.equal(evidenceValidity(observed, fixture.host).status, 'unknown');
});

test('a sourced live verification deferral preserves valid results and marks pending checks deferred', t => {
  const fixture = setup(t);
  const green = fixture.runTest();
  fixture.host.verificationDeferral = { active: true, source: 'fixture user instruction' };
  assert.equal(validationPlan([green], fixture.host)[0].action, 'reuse');
  writeFileSync(path.join(fixture.root, 'lock.json'), '{"fixture":2}');
  assert.equal(validationPlan([green], fixture.host)[0].status, 'deferred');
  fixture.host.verificationDeferral = { active: true };
  assert.equal(validationPlan([green], fixture.host)[0].action, 'rerun');
});

test('missing host.requests on a bound stage returns operation_scope_changed instead of TypeError', t => {
  const f = setup(t);
  const first = advance(f.task, f.host);
  const ev = f.evidence('done-ev', ['stage:task', 'acceptance:behavior']);
  delete f.host.requests.task;
  assert.throws(() => finishStep(f.task, first.stage, [ev.id], f.host), /Operation scope changed while running/);

  const f2 = setup(t);
  const run = advance(f2.task, f2.host);
  f2.complete(run, { claims: ['stage:task', 'acceptance:behavior'] });
  delete f2.host.requests.task;
  assert.deepEqual(nextAction(f2.task, f2.host), {
    stage: 'task',
    skill: 'documentation-sync',
    action: 'evidence_insufficient',
    reason: 'operation_scope_changed',
  });
});

test('reopening a restored completed write stage with omitted effect_state still enforces safe_retry and rejects invalid effect_state', t => {
  const f = setup(t);
  const run = advance(f.task, f.host);
  f.complete(run, { claims: ['stage:task', 'acceptance:behavior'] });

  const invalidPayload = JSON.parse(encodeTask(f.task));
  invalidPayload.steps.task.effect_state = 'bogus';
  assert.throws(() => restoreTask(JSON.stringify(invalidPayload), registry, inventory), /Invalid step state/);

  const omittedPayload = JSON.parse(encodeTask(f.task));
  delete omittedPayload.steps.task.effect_state;
  const restored = restoreTask(JSON.stringify(omittedPayload), registry, inventory);
  f.host.recoveryChecks.set(recoveryBinding(restored, f.host), { source: 'Host reconciled restored write', originalProjectBindings: { task: digest(realpathSync(f.root)) }, reconciled: true, failureEvidence: [] });
  f.host.reconciled = new Set([reconciliationBinding(restored, 'task', f.host)]);
  reopen(restored, 'task', f.host, { reason: 'Retry write', source: 'User', safeToRetry: true });
  f.host.recoveryChecks.set(recoveryBinding(restored, f.host), {
    source: 'Attempted not_executed bypass',
    reconciled: true,
    failureEvidence: [],
    stageDispositions: { task: { disposition: 'not_executed' } },
  });
  assert.equal(nextAction(restored, f.host).reason, 'recovered_execution_needs_explicit_disposition');
});

test('read_only workflow stage explicitly rejects destructive_actions_allowed', t => {
  const f = setup(t, { workflow_id: 'bug-repair' });
  const stageId = nextAction(f.task, f.host).stage;
  f.host.requests[stageId] = { capabilities: ['read_files', 'destructive_actions_allowed'], paths: ['README.md'] };
  const action = nextAction(f.task, f.host);
  assert.equal(action.action, 'permission_blocked');
  assert.equal(action.reason, 'read_only_stage');
});

for (const restored of [false, true]) test(`reusing the same write receipt needs fresh reconciliation (restored=${restored})`, t => {
  const { task: original, host, complete } = setup(t);
  const old = complete(advance(original, host), { claims: ['stage:task', 'acceptance:behavior'] });
  const task = restored ? restoreTask(encodeTask(original), registry, inventory) : original;
  if (restored) host.recoveryChecks.set(recoveryBinding(task, host), {
    source: 'Host inspected historical write', originalProjectBindings: { task: digest(realpathSync(host.root)) }, reconciled: true, failureEvidence: [],
  });
  host.reuse.task = [old.id];
  const retry = { reason: 'Reinspect historical effect', source: 'host', safeToRetry: true };
  host.reconciled = new Set([reconciliationBinding(task, 'task', host)]);
  reopen(task, 'task', host, retry);
  assert.equal(advance(task, host).action, 'reuse');
  host.reconciled.add(reconciliationBinding(task, 'task', host));
  reopen(task, 'task', host, retry);
  assert.equal(advance(task, host).action, 'reuse');
  assert.throws(() => reopen(task, 'task', host, retry), /reconciled/);
  host.reconciled.add(reconciliationBinding(task, 'task', host));
  reopen(task, 'task', host, retry);
});

test('POSIX literal backslashes cannot alias nested dependencies or grants', {skip: path.sep !== '/'}, t => {
  const { root, host, task } = setup(t);
  const literal = 'src\\main.mjs';
  symlinkSync('other.txt', path.join(root, literal));
  assert.throws(() => fingerprint(root, literal), /repository-relative|Symlink/);
  host.requests.task.paths = [literal];
  host.grants.forEach(grant => grant.paths = [literal]);
  host.skillChecks.task.request_binding = digest(host.requests.task);
  assert.equal(nextAction(task, host).action, 'permission_blocked');
});

test('restoration rejects malformed evidence claims before lookup', t => {
  const { task } = setup(t);
  for (const claims of [{}, 'stage:task', [1], null]) {
    task.evidence[0].claims = claims;
    assert.throws(() => restoreTask(encodeTask(task), registry, inventory), /Invalid evidence/);
  }
});

for (const state of ['running', 'validation_failed', 'completed', 'interrupted']) {
  test(`a write in state ${state} cannot be reconciled in a different worktree`, t => {
    const f = setup(t);
    const action = advance(f.task, f.host);
    if (state === 'validation_failed') finishStep(f.task, 'task', [], f.host, 'partial write');
    if (state === 'completed') f.complete(action);
    const task = state === 'interrupted' ? restoreTask(encodeTask(f.task), registry, inventory) : f.task;
    if (state === 'interrupted') f.host.recoveryChecks.set(recoveryBinding(task, f.host), {
      source: 'Host verified original attempt', reconciled: true, failureEvidence: [],
      originalProjectBindings: { task: digest(realpathSync(f.root)) },
    });
    const retry = { reason: 'Verify worktree', source: 'host', safeToRetry: true };
    f.host.root = setup(t).root;
    f.host.reconciled = new Set([reconciliationBinding(task, 'task', f.host)]);
    assert.throws(() => reopen(task, 'task', f.host, retry), /worktree/);
    assert.equal(task.steps.task.status, state);
    f.host.root = f.root;
    f.host.reconciled.add(reconciliationBinding(task, 'task', f.host));
    reopen(task, 'task', f.host, retry);
    assert.equal(task.steps.task.status, 'pending');
  });
}

test('a superseded independent review cannot supply a generic acceptance claim', t => {
  const f = setup(t, { skill_id: 'safe-code-review' });
  const review = { kind: 'review', independent: true, review_basis: f.host.reviewBinding };
  f.complete(advance(f.task, f.host), { ...review, claims: ['stage:task', 'acceptance:behavior'] });
  assert.equal(nextAction(f.task, f.host).action, 'complete');
  f.host.reviewBinding = 'different-baseline';
  f.complete(advance(f.task, f.host), { ...review, review_basis: f.host.reviewBinding });
  assert.equal(nextAction(f.task, f.host).reason, 'delivery_not_proven');
});

test('reopening a write cannot transfer the retry to another worktree', t => {
  const { task, host, complete } = setup(t);
  complete(advance(task, host));
  host.reconciled = new Set([reconciliationBinding(task, 'task', host)]);
  reopen(task, 'task', host, { reason: 'retry', source: 'host', safeToRetry: true });
  host.root = setup(t).root;
  assert.equal(advance(task, host).reason, 'operation_worktree_changed');
  assert.equal(task.steps.task.status, 'pending');
});

test('a legacy interrupted write needs trusted original worktree evidence', t => {
  const { task, host, root } = setup(t);
  advance(task, host);
  delete task.steps.task.project_binding;
  const restored = restoreTask(encodeTask(task), registry, inventory);
  const retry = { reason: 'legacy retry', source: 'host', safeToRetry: true };
  const check = { source: 'trusted execution ledger', reconciled: true, failureEvidence: [],
    originalProjectBindings: { task: digest(realpathSync(root)) } };
  host.root = setup(t).root;
  host.reconciled = new Set([reconciliationBinding(restored, 'task', host)]);
  assert.throws(() => reopen(restored, 'task', host, retry), /worktree/);
  host.recoveryChecks.set(recoveryBinding(restored, host), check);
  assert.throws(() => reopen(restored, 'task', host, retry), /worktree/);
  host.root = root;
  host.recoveryChecks.set(recoveryBinding(restored, host), check);
  host.reconciled.add(reconciliationBinding(restored, 'task', host));
  reopen(restored, 'task', host, retry);
  assert.equal(restored.steps.task.status, 'pending');
});

test('an unregistered risk cannot be waived by a matching generic claim', t => {
  const f = setup(t);
  f.evidence('claim', ['unclassified-risk:unknown']);
  f.host.risks = ['unknown'];
  assert.equal(nextAction(f.task, f.host).action, 'risk_check');
  f.host.risks = [];
  f.complete(advance(f.task, f.host), { claims: ['stage:task', 'acceptance:behavior'] });
  f.host.risks = ['unknown'];
  assert.equal(nextAction(f.task, f.host).reason, 'delivery_not_proven');
});

test('invalid claims are rejected at capture before entering the ledger', t => {
  const f = setup(t);
  assert.throws(() => f.evidence('invalid', [], { claims: 'invalid' }), /Invalid evidence/);
  assert.doesNotThrow(() => restoreTask(encodeTask(f.task), registry, inventory));
});

test('a changed imported project binding cannot override trusted worktree history', t => {
  const f = setup(t);
  advance(f.task, f.host);
  f.host.root = setup(t).root;
  f.task.steps.task.project_binding = digest(realpathSync(f.host.root));
  const task = restoreTask(encodeTask(f.task), registry, inventory);
  const retry = { reason: 'retry', source: 'host', safeToRetry: true };
  f.host.reconciled = new Set([reconciliationBinding(task, 'task', f.host)]);
  f.host.recoveryChecks.set(recoveryBinding(task, f.host), {
    source: 'original attempt', reconciled: true, failureEvidence: [],
    originalProjectBindings: { task: digest(realpathSync(f.root)) },
  });
  assert.throws(() => reopen(task, 'task', f.host, retry), /worktree/);
  assert.equal(task.steps.task.status, 'interrupted');
});

test('a completed read-only step can be reopened for a newly authorized worktree', t => {
  const f = setup(t, { skill_id: 'test-gap-analysis' });
  f.complete(advance(f.task, f.host));
  f.host.root = setup(t).root;
  reopen(f.task, 'task', f.host, { reason: 'new read', source: 'host' });
  assert.equal(advance(f.task, f.host).action, 'execute');
});

test('sparse evidence claims are rejected before JSON serialization', t => {
  const f = setup(t);
  assert.throws(() => f.evidence('sparse', [], { claims: Array(1) }), /Invalid evidence/);
});

test('narrowing a request cannot erase ambiguous imported effects', t => {
  const f = setup(t);
  f.complete(advance(f.task, f.host));
  delete f.task.steps.task.effect_state;
  const task = restoreTask(encodeTask(f.task), registry, inventory);
  const before = encodeTask(task);
  f.host.requests.task.capabilities = ['read_files'];
  const retry = { source: 'host', reason: 'inspect prior write', safeToRetry: true };
  f.host.reconciled = new Set([reconciliationBinding(task, 'task', f.host)]);
  const history = { source: 'host', reconciled: true, failureEvidence: [] };
  f.host.recoveryChecks.set(recoveryBinding(task, f.host), history);
  for (const origin of [undefined, 'another project']) {
    history.originalProjectBindings = { task: origin };
    assert.throws(() => reopen(task, 'task', f.host, retry), /worktree/);
    assert.equal(encodeTask(task), before);
  }
  history.originalProjectBindings.task = digest(realpathSync(f.root));
  reopen(task, 'task', f.host, retry);
  assert.equal(task.steps.task.status, 'pending');
});

test('a completed read can transition to a new write only with a current grant', t => {
  const f = setup(t);
  const request = f.host.requests.task;
  request.capabilities = ['read_files'];
  f.host.skillChecks.task.request_binding = digest(request);
  f.complete(advance(f.task, f.host));
  f.host.root = setup(t).root;
  request.capabilities.push('write_files');
  f.host.skillChecks.task.request_binding = digest(request);
  reopen(f.task, 'task', f.host, { reason: 'new scope', source: 'host' });
  const grants = f.host.grants;
  f.host.grants = grants.filter(g => g.capability !== 'write_files');
  assert.equal(nextAction(f.task, f.host).action, 'permission_blocked');
  f.host.grants = grants;
  assert.equal(advance(f.task, f.host).action, 'execute');
});

test('recovery refuses malformed historical failures before merging them', t => {
  const f = setup(t);
  const task = restoreTask(encodeTask(f.task), registry, inventory);
  const failure = f.evidence('failure', [], { kind: 'test', result: 'fail' });
  for (const claims of ['invalid', {}]) {
    const record = { ...failure, claims };
    f.host.trustedEvidence.add(digest(record));
    f.host.recoveryChecks.set(recoveryBinding(task, f.host), {
      source: 'legacy', reconciled: true, failureEvidence: [record],
    });
    assert.equal(advance(task, f.host).reason, 'recovered_failure_history_unverified');
    assert.equal(task.evidence.some(e => e.id === record.id), false);
    assert.doesNotThrow(() => restoreTask(encodeTask(task), registry, inventory));
  }
});
