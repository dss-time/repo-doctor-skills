/** Platform-neutral serial coordination. No command execution, network or persistence.
 * Registry and host attestations are trusted inputs, never imported from Task Context.
 */
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const operationBinding = host => digest(host.requests ?? {});
export const taskBinding = task => digest({ id: task.id, goal: task.goal, acceptance: task.acceptance, decisions: task.decisions });
const copy = value => JSON.parse(JSON.stringify(value));
const assert = (ok, message) => { if (!ok) throw new Error(message); };
const recovered = new WeakMap();
// Reconciliation generations are runtime-only, including for tasks that were never imported.
const runtimeTasks = new WeakMap();
const runtimeExecutions = new WeakMap();
const states = new Set(['pending', 'running', 'completed', 'reused', 'skipped', 'evidence_insufficient', 'permission_blocked', 'validation_failed', 'interrupted']);
const allowedCapabilities = ['read_files', 'write_files', 'run_shell_commands', 'access_network', 'destructive_actions_allowed'];
const safePath = p => typeof p === 'string' && p !== ''
  && (path.sep !== '/' || !p.includes('\\'))
  && !path.isAbsolute(p) && !path.win32.isAbsolute(p) && !/^[A-Za-z]:/.test(p) && !p.split(/[\\/]/).includes('..');

function checkPath(root, relative) {
  assert(safePath(relative), 'Dependency path must be repository-relative');
  let current = realpathSync(root);
  for (const part of relative.split(/[\\/]/)) {
    current = path.join(current, part);
    try { assert(!lstatSync(current).isSymbolicLink(), 'Symlink paths require host inspection'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return current;
}

// Include directory membership (new/deleted files), executable bits and file bytes.
// Never follow symlinks or read outside the explicitly supplied repository root.
export function fingerprint(root, relative) {
  const current = checkPath(root, relative);
  try { lstatSync(current); } catch (error) { if (error.code === 'ENOENT') return 'missing'; throw error; }
  function visit(file) {
    const stat = lstatSync(file);
    assert(!stat.isSymbolicLink(), 'Symlink dependencies require host inspection');
    if (stat.isDirectory()) return readdirSync(file).sort().map(name => [name, visit(path.join(file, name))]);
    assert(stat.isFile(), 'Only regular files/directories can be fingerprinted');
    return [stat.mode & 0o111, createHash('sha256').update(readFileSync(file)).digest('hex')];
  }
  return digest(visit(current));
}

const validClaims = claims => claims === undefined
  || (Array.isArray(claims) && Array.from(claims).every(c => typeof c === 'string'));

export function captureEvidence(root, input, environment) {
  assert(typeof input.id === 'string' && validClaims(input.claims), 'Invalid evidence or claims');
  assert(input.id && input.source && input.summary, 'Evidence needs id, source and summary');
  assert(Array.isArray(input.dependencies) && input.dependencies.length, 'Evidence needs dependency coverage');
  const bindings = Object.fromEntries(input.dependencies.map(p => [p, fingerprint(root, p)]));
  return { ...copy(input), project_binding: digest(realpathSync(root)), bindings,
    environment: copy(environment), recorded_at: new Date().toISOString() };
}

export function evidenceValidity(evidence, host) {
  if (!evidence || !host.trustedEvidence?.has(digest(evidence))) return { status: 'unknown', reason: 'source_not_attested' };
  if (!['pass', 'fail'].includes(evidence.result)) return { status: 'unknown', reason: 'result_not_observed' };
  if (evidence.kind === 'review' && (evidence.independent !== true || !host.reviewBinding || evidence.review_basis !== host.reviewBinding)) {
    return { status: 'stale', reason: 'independent_review_basis_changed' };
  }
  if (!evidence.project_binding) return { status: 'unknown', reason: 'project_binding_missing' };
  try {
    if (evidence.project_binding !== digest(realpathSync(host.root))) return { status: 'stale', reason: 'project_binding_changed' };
  } catch {
    return { status: 'unknown', reason: 'project_binding_unavailable' };
  }
  let unknownReason = evidence.coverage_complete !== true || !evidence.bindings || !Object.keys(evidence.bindings).length
    || !evidence.environment || (!Object.keys(evidence.environment).length && !evidence.external_dependencies?.length)
    ? 'dependency_or_environment_coverage_unknown' : null;
  if (evidence.kind === 'test' && (!evidence.command || !evidence.cwd || !Number.isInteger(evidence.exit_code) || (evidence.result === 'pass' ? evidence.exit_code !== 0 : evidence.exit_code === 0))) {
    unknownReason ??= 'execution_receipt_missing';
  }
  if (evidence.kind === 'signal' && (!evidence.command || !evidence.cwd || !Number.isInteger(evidence.exit_code)
      || evidence.observed_target_failure !== true || !evidence.success_criterion || !evidence.failure_criterion)) {
    unknownReason ??= 'reliable_failure_signal_missing';
  }
  if (evidence.external_dependencies !== undefined &&
      (!Array.isArray(evidence.external_dependencies) || evidence.external_dependencies.some(key =>
        typeof key !== 'string' || !key || !Object.hasOwn(evidence.environment ?? {}, key)
        || evidence.environment[key] === null || evidence.environment[key] === undefined))) {
    unknownReason ??= 'external_state_binding_missing';
  }
  for (const [key, value] of Object.entries(evidence.environment ?? {})) {
    if (value === null || value === undefined || !Object.hasOwn(host.environment ?? {}, key)
        || host.environment[key] === undefined || host.environment[key] === null) {
      unknownReason ??= `environment_unknown:${key}`; continue;
    }
    if (!isDeepStrictEqual(host.environment[key], value)) return { status: 'stale', reason: `environment_changed:${key}` };
  }
  for (const [file, hash] of Object.entries(evidence.bindings ?? {})) {
    try {
      if (fingerprint(host.root, file) !== hash) return { status: 'stale', reason: `dependency_changed:${file}` };
    } catch (error) { unknownReason ??= error.message; }
  }
  if (unknownReason) return { status: 'unknown', reason: unknownReason };
  return evidence.result === 'pass' ? { status: 'valid', reason: 'attested_inputs_unchanged' } : { status: 'failed', reason: 'observed_failure' };
}

export function validationPlan(evidence, host) {
  return evidence.map(item => {
    const validity = evidenceValidity(item, host);
    if (item.kind === 'test' && validity.status === 'failed'
        && host.verificationDeferral?.active === true && host.verificationDeferral.source) {
      return { id: item.id, ...validity, action: 'investigate' };
    }
    if (item.kind === 'test' && (validity.status === 'stale' || (validity.status === 'unknown' && item.result !== 'fail'))
        && host.verificationDeferral?.active === true && host.verificationDeferral.source) {
      return { id: item.id, status: 'deferred', action: 'defer', reason: validity.reason };
    }
    return { id: item.id, ...validity, action: validity.status === 'valid' ? 'reuse' : validity.status === 'unknown' ? 'investigate' : 'rerun' };
  });
}

export function reviewBinding(root, task, baseline, files) {
  assert(baseline && Array.isArray(files) && files.length, 'Review needs a baseline and complete changed/related paths');
  return digest({ baseline, goal: task.goal, acceptance: task.acceptance, decisions: task.decisions,
    files: [...new Set(files)].sort().map(file => [file, fingerprint(root, file)]) });
}

function definition(task, registry, inventory) {
  assert(runtimeTasks.has(task), 'Untrusted Task Context: use createTask or restoreTask');
  assert(task.registry_binding === digest(registry), 'Registry changed; explicitly migrate/reselect workflow');
  if (task.workflow_id) {
    const workflow = registry.workflows[task.workflow_id];
    assert(workflow, 'Unknown registered workflow');
    return workflow;
  }
  assert(inventory.has(task.skill_id), 'Unknown single Skill');
  return { stages: [{ id: 'task', type: 'skill', skill: task.skill_id, optional: false, condition: 'always', prerequisites: [], next: [], permission: 'request_scoped', stop_conditions: [] }], stop_conditions: [] };
}

export function createTask({ id, goal, acceptance, workflow_id = null, skill_id = null }, registry, inventory) {
  assert(id && goal && Array.isArray(acceptance) && acceptance.length, 'Goal and acceptance are required');
  assert(acceptance.every(item => typeof item === 'string' && item.length) && new Set(acceptance).size === acceptance.length, 'Acceptance IDs must be distinct strings');
  assert(Boolean(workflow_id) !== Boolean(skill_id), 'Choose one registered workflow or one existing Skill');
  const task = { schema_version: 2, id, goal, acceptance: copy(acceptance), workflow_id, skill_id,
    registry_binding: digest(registry), decisions: [], scope: { files: [], modules: [], interfaces: [] },
    risks: [], permission_refs: [], evidence: [], changes: [], unresolved: [], next_actions: [],
    current_stage: null, steps: {}, history: [] };
  runtimeTasks.set(task, { session: randomUUID(), stageDispositions: new Map() });
  for (const stage of definition(task, registry, inventory).stages) task.steps[stage.id] = { status: 'pending', attempts: 0, evidence_ids: [] };
  return task;
}

function evidenceFor(task, ids, host) {
  return ids?.length > 0 && ids.every(id => {
    const evidence = task.evidence.find(e => e.id === id);
    return evidence?.task_binding === taskBinding(task) && evidenceValidity(evidence, host).status === 'valid';
  });
}
function condition(task, name, host) {
  if (name === 'always') return true;
  const fact = host.conditions?.[name];
  return fact && typeof fact.value === 'boolean' && fact.reason && evidenceFor(task, fact.evidence_ids, host) ? fact.value : undefined;
}
function permission(skill, stage, task, host) {
  const metadata = host.inventory.get(skill);
  if (!metadata || !['draft', 'beta', 'stable'].includes(metadata.status)) return 'skill_unavailable';
  const request = host.requests?.[stage.id];
  if (!request) return 'operation_scope_missing';
  if (!Array.isArray(request.capabilities) || !request.capabilities.length) return 'capabilities_missing';
  if (stage.permission === 'write_scoped' && !request.capabilities.includes('write_files')) return 'write_scope_missing';
  if (stage.permission === 'read_only' && (request.capabilities.includes('write_files') || request.capabilities.includes('destructive_actions_allowed'))) return 'read_only_stage';
  for (const capability of request.capabilities) {
    if (!allowedCapabilities.includes(capability) || metadata.permissions?.[capability] !== true
        || host.capabilities?.[capability] !== true) return `capability_denied:${capability}`;
    const grants = host.grants?.filter(g => g.task_id === task.id && g.capability === capability && g.source
      && g.skills.includes(skill)) ?? [];
    if (!grants.length) return `user_authorization_missing:${capability}`;
    if (['read_files', 'write_files'].includes(capability)) {
      if (!request.paths?.length || request.paths.some(p => !safePath(p))) return 'explicit_paths_missing';
      if (request.paths.some(p => !grants.some(g => g.paths?.includes(p)))) return `path_not_authorized:${capability}`;
      try { for (const p of request.paths) checkPath(host.root, p); } catch { return 'unsafe_path'; }
    } else if (!request.operation || !grants.some(g => g.operations?.includes(request.operation))) return `operation_not_authorized:${capability}`;
  }
  const check = host.skillChecks?.[stage.id];
  if (!check?.source || check.request_binding !== digest(request) || check.skill_binding !== digest(metadata) || check.allowed !== true) return 'skill_scope_not_verified';
  if (request.capabilities.includes('run_shell_commands') && request.preflight !== 'safe') return 'command_preflight_missing';
  return null;
}

function potentiallyEffectful(stage, host) {
  return host.requests?.[stage.id]?.capabilities?.some(c => c !== 'read_files') || stage.permission === 'write_scoped';
}

function writes(stage, host) {
  return stage.permission === 'write_scoped' || (stage.permission === 'request_scoped' && host.requests?.[stage.id]?.capabilities?.includes('write_files'));
}

export function reconciliationBinding(task, stageId, host) {
  return digest({ worktree: realpathSync(host.root), intent: taskBinding(task), stage: stageId,
    step: task.steps[stageId], request: host.requests?.[stageId], session: runtimeTasks.get(task)?.session,
    revision: runtimeTasks.get(task)?.stageDispositions.get(stageId)?.revision ?? 0 });
}

export function recoveryBinding(task, host) {
  const record = recovered.get(task);
  if (!record) return null;
  const { checkpoint, import_id } = record;
  return digest({ checkpoint: { checkpoint, import_id }, worktree: realpathSync(host.root),
    intent: taskBinding(task), requests: host.requests, skillChecks: host.skillChecks });
}

export function recoveredExecutionBinding(task, stageId, host) {
  return digest({ recovery: recoveryBinding(task, host), stage: stageId, attempts: task.steps[stageId]?.attempts,
    execution_nonce: task.steps[stageId]?.execution_nonce, request: host.requests?.[stageId],
    disposition_revision: runtimeTasks.get(task)?.stageDispositions.get(stageId)?.revision ?? 0 });
}

function invalidateRecoveryDisposition(task, stageId, needsRetry = false) {
  const stages = runtimeTasks.get(task)?.stageDispositions;
  if (!stages) return;
  const previous = stages.get(stageId);
  stages.set(stageId, { revision: (previous?.revision ?? 0) + 1, needsRetry: needsRetry || previous?.needsRetry === true });
}

function riskPolicy(host, risk) {
  const policies = host.registry.coordination?.risk_requirements ?? {};
  return Object.hasOwn(policies, risk) ? policies[risk] : null;
}

function requirement(task, requirement, host) {
  if (requirement.unclassified) return false;
  return task.evidence.some(e => Array.isArray(e.claims) && e.claims.includes(requirement.claim)
    && e.task_binding === taskBinding(task) && e.operation_binding === operationBinding(host)
    && (!requirement.skill || e.skill === requirement.skill)
    && (!requirement.kind || e.kind === requirement.kind)
    && evidenceValidity(e, host).status === 'valid');
}

function stepEvidence(task, stage, host, executionOwner = task) {
  const step = task.steps[stage.id];
  if (!evidenceFor(task, step.evidence_ids, host)) return false;
  const explicitReuse = step.status === 'reused'
    && Array.isArray(host.reuse?.[stage.id]) && digest(host.reuse[stage.id]) === digest(step.evidence_ids);
  if (step.status === 'reused' && !explicitReuse) return false;
  const request = host.requests[stage.id];
  const execution = runtimeExecutions.get(executionOwner)?.get(stage.id);
  const evidence = step.evidence_ids.map(id => task.evidence.find(e => e.id === id));
  const scoped = evidence.filter(e => e.skill === stage.skill && e.request_binding === digest(request) && Array.isArray(e.claims) && e.claims.includes(`stage:${stage.id}`)
    && (explicitReuse || (execution?.nonce === step.execution_nonce && execution?.worktree === realpathSync(host.root)
      && typeof step.execution_nonce === 'string' && e.execution_attempt === step.attempts
      && e.execution_nonce === step.execution_nonce)));
  if (!scoped.length) return false;
  if (request.verification === true && request.capabilities.includes('run_shell_commands')
      && !scoped.some(e => e.kind === 'test' && e.command === request.operation && e.cwd === (request.cwd ?? '.'))) return false;
  if (stage.skill === 'safe-code-review' && !scoped.some(e => e.kind === 'review' && e.independent === true
      && e.review_basis && e.review_basis === host.reviewBinding)) return false;
  if (stage.skill === 'bug-root-cause-analysis' && !scoped.some(e => e.signal_ids?.length
      && e.signal_ids.every(id => task.evidence.some(signal => signal.id === id && signal.kind === 'signal' && signal.task_binding === taskBinding(task)
        && evidenceValidity(signal, host).status === 'valid')))) return false;
  return true;
}

function failureResolutionMatches(failed, replacement, validity) {
  if (failed.command !== replacement.command || failed.cwd !== replacement.cwd
      || !isDeepStrictEqual(failed.bindings, replacement.bindings)) return false;
  if (validity.status !== 'unknown') return isDeepStrictEqual(failed.environment, replacement.environment);
  if (validity.reason !== 'external_state_binding_missing' && !validity.reason.startsWith('environment_unknown:')) return false;
  const dependencies = failed.external_dependencies === undefined ? [] : failed.external_dependencies;
  if (!Array.isArray(dependencies) || dependencies.some(key => typeof key !== 'string' || !key)) return false;
  const keys = new Set([...Object.keys(failed.environment), ...dependencies]);
  return [...keys].every(key => {
    const recorded = Object.hasOwn(failed.environment, key) ? failed.environment[key] : undefined;
    const observed = replacement.environment[key];
    return Object.hasOwn(replacement.environment, key) && observed !== null && observed !== undefined
      && (recorded === null || recorded === undefined || isDeepStrictEqual(recorded, observed));
  });
}

// The current host reconciles failure history for this import. A checkpoint
// can retain receipt bytes, but cannot prove that its history is complete.
function reconciledFailureEvidence(task, host, recoveryCheck) {
  if (!Array.isArray(recoveryCheck.failureEvidence)) return null;
  const byId = new Map(task.evidence.map(item => [item.id, item]));
  const unconfirmed = new Set(recovered.get(task).outOfIntentFailures);
  for (const failed of recoveryCheck.failureEvidence) {
    if (typeof failed?.id !== 'string' || !failed.id || !validClaims(failed.claims) || failed.kind !== 'test' || failed.result !== 'fail') return null;
    const signature = digest(failed);
    if (!host.trustedEvidence?.has(signature)) return null;
    const existing = byId.get(failed.id);
    if (existing && digest(existing) !== signature) return null;
    byId.set(failed.id, failed);
    unconfirmed.delete(signature);
  }
  return [...byId.values()].filter(item => !unconfirmed.size || !unconfirmed.has(digest(item)));
}

function unresolvedFailures(task, host, evidence) {
  const unresolved = [];
  for (const failed of evidence.filter(e => e.kind === 'test' && e.result === 'fail')) {
    const validity = evidenceValidity(failed, host);
    if (validity.status === 'stale' || validity.reason === 'source_not_attested') continue;
    const resolution = host.failureResolutions?.get(digest(failed));
    const replacement = resolution?.source && task.evidence.find(e => e.id === resolution.replacement);
    if (!replacement || replacement.task_binding !== taskBinding(task) || replacement.kind !== 'test'
        || evidenceValidity(replacement, host).status !== 'valid' || !failureResolutionMatches(failed, replacement, validity)
        || !(Date.parse(replacement.recorded_at) > Date.parse(failed.recorded_at))) {
      unresolved.push(failed);
    }
  }
  return unresolved;
}

/** Recompute a decision every time. No imported context field grants execution authority. */
export function nextAction(task, host) {
  assert(new Set(task.evidence.map(e => e.id)).size === task.evidence.length, 'Duplicate evidence IDs');
  const workflow = definition(task, host.registry, host.inventory);
  assert(Object.keys(task.steps).length === workflow.stages.length && workflow.stages.every(s => task.steps[s.id]), 'Task stages differ from Registry');
  if (!host.scopeReviewed) return { action: 'evidence_insufficient', reason: 'risk_and_dependency_scope_not_reviewed' };
  if (workflow.stages.length > 1 && !host.continuationAuthorized) return { action: 'permission_blocked', reason: 'continuous_workflow_not_authorized' };
  if (host.openDecisions?.length) return { action: 'decision_required', skill: 'requirements-clarification', reason: host.openDecisions.join(', ') };
  if (host.activeStops?.length) return { action: 'blocked', reason: host.activeStops.join(', ') };
  const recovery = recoveryBinding(task, host);
  const recoveryCheck = recovery && host.recoveryChecks?.get(recovery);
  if (recovery && (!recoveryCheck?.source || recoveryCheck.reconciled !== true)) return { action: 'blocked', reason: 'recovered_execution_state_needs_reconciliation' };
  const evidence = recovery ? reconciledFailureEvidence(task, host, recoveryCheck) : task.evidence;
  if (!evidence) return { action: 'evidence_insufficient', reason: 'recovered_failure_history_unverified' };
  // Unknown effects cannot disappear when an optional predicate or prerequisite changes.
  const inflight = workflow.stages.find(stage => ['running', 'interrupted'].includes(task.steps[stage.id].status));
  if (inflight) return { stage: inflight.id, skill: inflight.skill, action: 'blocked', reason: 'inflight_operation_needs_reconciliation' };
  const uncertain = workflow.stages.find(stage => task.steps[stage.id].effect_state === 'uncertain');
  if (uncertain) return { stage: uncertain.id, skill: uncertain.skill, action: 'validation_failed', reason: 'failed_operation_needs_reconciliation' };
  const project = digest(realpathSync(host.root));
  const pinned = runtimeTasks.get(task).projectBinding;
  if ((pinned && pinned !== project)
    || Object.values(recoveryCheck?.originalProjectBindings ?? {}).some(origin => origin !== project)
    || Object.values(task.steps).some(step =>
    step.project_binding && step.effect_state !== 'none' && step.project_binding !== project)) {
    return { action: 'blocked', reason: 'operation_worktree_changed' };
  }
  const completed = new Set();
  for (const stage of workflow.stages) {
    const step = task.steps[stage.id];
    if (stage.prerequisites.some(id => !completed.has(id))) continue;
    if (step.request_binding && (!host.requests?.[stage.id] || step.request_binding !== digest(host.requests[stage.id]))) {
      return { stage: stage.id, skill: stage.skill, action: 'evidence_insufficient', reason: 'operation_scope_changed' };
    }
    const applies = condition(task, stage.condition, host);
    const decision = { stage: stage.id, skill: stage.skill };
    const stopAssessments = [...new Set([...(workflow.stop_conditions ?? []), ...stage.stop_conditions])].map(name => [name, condition(task, name, host)]);
    const stop = stopAssessments.find(([, value]) => value === true);
    if (stop) return { ...decision, action: 'blocked', reason: `stop_condition:${stop[0]}` };
    const unknownStop = stopAssessments.find(([, value]) => value === undefined);
    if (unknownStop) return { ...decision, action: 'evidence_insufficient', reason: `stop_condition_unknown:${unknownStop[0]}` };
    if (applies === undefined) return { ...decision, action: 'evidence_insufficient', reason: `condition_unknown:${stage.condition}` };
    if (step.status === 'validation_failed') return { ...decision, action: 'validation_failed', reason: step.reason || 'explicit_retry_required' };
    // Completed effects stay protected even when applicability changes. A new receipt
    // is not a reconciliation of the previous attempt's potentially different effects.
    const wasCompleted = ['completed', 'reused'].includes(step.status);
    const effectful = step.effect_state === 'known' || writes(stage, host)
      || host.requests?.[stage.id]?.capabilities?.some(c => c !== 'read_files');
    if (stage.type === 'skill' && wasCompleted) {
      const denied = permission(stage.skill, stage, task, host);
      if (denied) return { ...decision, action: 'permission_blocked', reason: denied };
      if (!stepEvidence(task, stage, host)) {
        if (effectful && !evidenceFor(task, step.evidence_ids, host)) return { ...decision, action: 'blocked', reason: 'stale_write_result_needs_reconciliation' };
        const reusable = host.reuse?.[stage.id];
        if (reusable) {
          const provisional = copy(task);
          provisional.steps[stage.id].status = 'reused';
          provisional.steps[stage.id].evidence_ids = reusable;
          if (stepEvidence(provisional, stage, host)) return { ...decision, action: 'reuse', evidence_ids: [...reusable], reason: 'explicit_recovered_or_historical_result_reuse' };
        }
        if (effectful) return { ...decision, action: 'blocked', reason: 'stale_write_result_needs_reconciliation' };
      }
    }
    if (!applies) {
      if (!stage.optional) return { ...decision, action: 'evidence_insufficient', reason: `required_condition_false:${stage.condition}` };
      // Applicability must not erase a completed operation or its known effects.
      if (['completed', 'reused'].includes(step.status)) {
        if (stage.type === 'skill' && !stepEvidence(task, stage, host)) return { ...decision, action: 'evidence_insufficient', reason: 'historical_stage_requires_explicit_reuse' };
        completed.add(stage.id); continue;
      }
      if (stage.type === 'skill') {
        const reusable = host.reuse?.[stage.id];
        if (reusable) {
          const provisional = copy(task);
          provisional.steps[stage.id].status = 'reused';
          provisional.steps[stage.id].evidence_ids = reusable;
          const denied = permission(stage.skill, stage, task, host);
          if (denied) return { ...decision, action: 'permission_blocked', reason: denied };
          if (stepEvidence(provisional, stage, host)) return { ...decision, action: 'reuse', evidence_ids: [...reusable], reason: 'observed_effect_before_checkpoint_recovery' };
        }
        if (recovery) {
          const disposition = host.recoveredExecutionChecks?.get(recoveredExecutionBinding(task, stage.id, host));
          if (!disposition?.source || disposition.disposition !== 'not_executed' || runtimeTasks.get(task).stageDispositions.get(stage.id)?.needsRetry) {
            return { ...decision, action: 'blocked', reason: 'recovered_skipped_effect_needs_disposition' };
          }
        }
      }
      if (step.status !== 'skipped' || step.condition_binding !== digest(host.conditions[stage.condition])) return { ...decision, action: 'skip', reason: `not_applicable:${stage.condition}` };
      completed.add(stage.id); continue;
    }
    if (stage.type === 'gate') {
      const children = workflow.stages.filter(s => s.approval_gate === stage.id);
      if (!children.length) return { ...decision, action: 'permission_blocked', reason: 'gate_has_no_consumer' };
      for (const child of children) {
        const denied = permission(child.skill, child, task, host);
        if (denied) return { ...decision, action: 'permission_blocked', reason: denied };
      }
      // Always re-evaluate gates against host grants, never reuse persisted approval.
      if (step.status !== 'completed') return { ...decision, action: 'approve', reason: 'existing_scoped_host_authorization' };
      completed.add(stage.id); continue;
    }
    const denied = permission(stage.skill, stage, task, host);
    if (denied) return { ...decision, action: 'permission_blocked', reason: denied };
    if (['completed', 'reused'].includes(step.status) && stepEvidence(task, stage, host)) {
      completed.add(stage.id); continue;
    }
    // Risk checks are additive obligations referencing existing Skills, not new workflows.
    if (potentiallyEffectful(stage, host)) {
      const gap = (host.risks ?? []).flatMap(r => riskPolicy(host, r)?.before_write ?? [{ claim: `unclassified-risk:${r}`, unclassified: true }])
        .find(r => !requirement(task, r, host));
      if (gap) return { ...decision, action: 'risk_check', requirement: gap, reason: 'risk_requires_additional_evidence' };
    }
    const candidate = host.reuse?.[stage.id];
    if (candidate) {
      const provisional = copy(task); provisional.steps[stage.id].evidence_ids = candidate; provisional.steps[stage.id].status = 'reused';
      if (stepEvidence(provisional, stage, host)) return { ...decision, action: 'reuse', evidence_ids: [...candidate], reason: 'valid_existing_result' };
    }
    if ((writes(stage, host) || step.effect_state === 'known' || host.requests[stage.id].capabilities.some(c => c !== 'read_files')) && ['completed', 'reused'].includes(step.status)) {
      return { ...decision, action: 'blocked', reason: 'stale_write_result_needs_reconciliation' };
    }
    if (host.verificationDeferral?.active === true) {
      const request = host.requests[stage.id];
      if (!host.verificationDeferral.source) {
        return { ...decision, action: 'evidence_insufficient', reason: 'verification_deferral_source_missing' };
      }
      if (request.capabilities.includes('run_shell_commands') && typeof request.verification !== 'boolean') {
        return { ...decision, action: 'evidence_insufficient', reason: 'command_verification_purpose_unknown' };
      }
      if (request.verification === true) {
        const currentFailures = unresolvedFailures(task, host, evidence);
        return { ...decision, action: 'evidence_insufficient', reason: 'verification_deferred',
          verification_status: 'verification_deferred', source: host.verificationDeferral.source,
          pending: host.verificationDeferral.pending ?? [],
          unresolved_failures: currentFailures.map(item => ({ evidence_id: item.id, ...evidenceValidity(item, host) })),
          release_authorized: false };
      }
    }
    if (recovery && stage.type === 'skill') {
      const disposition = host.recoveredExecutionChecks?.get(recoveredExecutionBinding(task, stage.id, host));
      const needsRetry = runtimeTasks.get(task).stageDispositions.get(stage.id)?.needsRetry;
      if (!disposition?.source || !['not_executed', 'safe_retry'].includes(disposition.disposition)
          || (needsRetry && disposition.disposition !== 'safe_retry')
          || (disposition.disposition === 'safe_retry' && !host.reconciled?.has(reconciliationBinding(task, stage.id, host)))) {
        return { ...decision, action: 'blocked', reason: 'recovered_execution_needs_explicit_disposition' };
      }
    }
    const unresolved = unresolvedFailures(task, host, evidence).find(failed => {
      const repair = host.failureRepairs?.get(digest(failed));
      return !repair?.source || repair.stages?.[stage.id] !== digest(host.requests[stage.id]);
    });
    if (unresolved) return { ...decision, action: evidenceValidity(unresolved, host).status === 'unknown' ? 'evidence_insufficient' : 'validation_failed', reason: 'unresolved_current_test_failure', evidence_id: unresolved.id };
    return { ...decision, action: 'execute', reason: ['completed', 'reused'].includes(step.status) ? 'prior_evidence_stale_or_unknown' : 'applicable_stage', mode: host.execution === 'same_agent' ? 'same_agent' : 'manual_handoff' };
  }
  if (completed.size !== workflow.stages.length) return { action: 'evidence_insufficient', reason: 'unresolved_dependencies' };
  const obligations = [
    ...task.acceptance.map(id => ({ claim: `acceptance:${id}` })),
    ...([...completed].some(id => {
      const stage = workflow.stages.find(s => s.id === id);
      return task.steps[id].status !== 'skipped'
        && ['feature-implementation', 'safe-fix-implementation', 'safe-test-implementation'].includes(stage.skill);
    }) ? [{ claim: 'behavior-validation', kind: 'test' }] : []),
    ...(host.deliveryRequirements ?? []),
    ...(host.risks ?? []).flatMap(r => {
      const rules = riskPolicy(host, r);
      return rules ? [...rules.before_write, ...rules.before_delivery] : [{ claim: `unclassified-risk:${r}`, unclassified: true }];
    }),
  ];
  const failure = unresolvedFailures(task, host, evidence)[0];
  if (failure) return { action: evidenceValidity(failure, host).status === 'unknown' ? 'evidence_insufficient' : 'validation_failed', reason: 'unresolved_current_test_failure', evidence_id: failure.id };
  const missing = obligations.filter(r => !requirement(task, r, host));
  if (host.verificationDeferral?.active === true) {
    if (!host.verificationDeferral.source) return { action: 'evidence_insufficient', reason: 'verification_deferral_source_missing' };
    return { action: 'evidence_insufficient', reason: 'verification_deferred',
      verification_status: 'verification_deferred',
      source: host.verificationDeferral.source,
      pending: host.verificationDeferral.pending ?? [], missing,
      unresolved: [...task.unresolved], release_authorized: false };
  }
  if (task.unresolved.length || missing.length) return { action: 'evidence_insufficient', reason: 'delivery_not_proven', missing };
  return { action: 'complete', reason: 'applicable_stages_and_acceptance_proven', release_authorized: false };
}

function event(task, stage, status, reason) {
  task.current_stage = stage;
  task.history.push({ sequence: task.history.length + 1, stage, status, reason });
}

export function advance(task, host) {
  const recovery = recoveryBinding(task, host);
  const check = recovery && host.recoveryChecks?.get(recovery);
  if (check?.source && check.reconciled === true) {
    const evidence = reconciledFailureEvidence(task, host, check);
    if (evidence) {
      const existing = new Set(task.evidence.map(item => item.id));
      task.evidence.push(...copy(evidence.filter(item => !existing.has(item.id))));
    }
  }
  const action = nextAction(task, host);
  if (['skip', 'approve', 'reuse', 'execute'].includes(action.action)) {
    const worktree = ['execute', 'reuse'].includes(action.action) ? realpathSync(host.root) : null;
    const step = task.steps[action.stage];
    step.status = { skip: 'skipped', approve: 'completed', reuse: 'reused', execute: 'running' }[action.action];
    step.reason = action.reason;
    if (worktree) {
      step.request_binding = digest(host.requests[action.stage]);
      step.project_binding = digest(worktree);
      if (host.requests[action.stage].capabilities.some(c => c !== 'read_files')) {
        runtimeTasks.get(task).projectBinding = step.project_binding;
      }
      if (!runtimeExecutions.has(task)) runtimeExecutions.set(task, new Map());
      runtimeExecutions.get(task).set(action.stage, {
        worktree, effectful: host.requests[action.stage].capabilities.some(c => c !== 'read_files'),
      });
    }
    if (action.action === 'execute') {
      step.attempts++;
      step.execution_nonce = randomUUID();
      runtimeExecutions.get(task).get(action.stage).nonce = step.execution_nonce;
      step.effect_state = host.requests[action.stage].capabilities.some(c => c !== 'read_files') ? 'uncertain' : 'none';
    }
    if (action.action === 'skip') {
      const stage = definition(task, host.registry, host.inventory).stages.find(s => s.id === action.stage);
      step.condition_binding = digest(host.conditions[stage.condition]);
    }
    if (action.action === 'reuse') {
      step.effect_state = host.requests[action.stage].capabilities.some(c => c !== 'read_files') ? 'known' : 'none';
      invalidateRecoveryDisposition(task, action.stage, step.effect_state === 'known');
    }
    if (action.evidence_ids) step.evidence_ids = [...action.evidence_ids];
    event(task, action.stage, step.status, action.reason);
  }
  task.next_actions = [copy(action)];
  return action;
}

export function finishStep(task, stageId, evidenceIds, host, failureReason = null, attempt = null) {
  const stage = definition(task, host.registry, host.inventory).stages.find(s => s.id === stageId);
  const step = task.steps[stageId];
  assert(stage && step?.status === 'running', 'Only a running stage may finish');
  assert(host.requests?.[stageId] && step.request_binding === digest(host.requests[stageId]), 'Operation scope changed while running');
  const denied = permission(stage.skill, stage, task, host);
  assert(!denied, denied);
  if (failureReason) {
    const execution = runtimeExecutions.get(task)?.get(stageId);
    const currentNonce = execution?.nonce;
    assert(currentNonce && currentNonce === step.execution_nonce
      && execution.worktree === realpathSync(host.root)
      && (attempt === null ? step.attempts === 1 && !recovered.has(task)
        : attempt.execution_attempt === step.attempts && attempt.execution_nonce === currentNonce),
    'Failure requires the current-attempt execution binding after a retry');
    step.status = 'validation_failed'; step.reason = failureReason; step.evidence_ids = [...evidenceIds];
  }
  else {
    const provisional = copy(task); provisional.steps[stageId].evidence_ids = evidenceIds;
    assert(stepEvidence(provisional, stage, host, task), 'Completion requires valid, scoped current-attempt evidence and independent review');
    step.evidence_ids = [...evidenceIds]; step.status = 'completed'; step.effect_state = step.effect_state === 'none' ? 'none' : 'known';
  }
  event(task, stageId, step.status, failureReason || 'observed_completion');
}

/** Reopening is an explicit host decision; only descendants are reopened.
 * Evidence is retained, so still-valid independent checks can be reused.
 */
export function reopen(task, stageId, host, { reason, source, safeToRetry = false } = {}) {
  assert(reason && source, 'Reopen requires a sourced reason');
  const workflow = definition(task, host.registry, host.inventory);
  assert(Object.hasOwn(task.steps, stageId), 'Unknown stage');
  const affected = new Set([stageId]);
  let changed = true;
  while (changed) { changed = false; for (const stage of workflow.stages) {
    if (!affected.has(stage.id) && stage.prerequisites.some(id => affected.has(id))) { affected.add(stage.id); changed = true; }
  } }
  // Decide from the previous attempt, independently of the next request.
  // Imported attempts are ambiguous unless the host verifies their history.
  const reconcile = new Set();
  for (const id of affected) {
    const stage = workflow.stages.find(s => s.id === id);
    const step = task.steps[id];
    const execution = runtimeExecutions.get(task)?.get(id);
    const priorAttempt = stage.type === 'skill' && ['completed', 'reused', 'validation_failed'].includes(step.status);
    if (['running', 'interrupted'].includes(step.status) || step.effect_state === 'uncertain'
        || (priorAttempt && (execution?.effectful !== false || step.effect_state === 'known'))) {
      reconcile.add(id);
      // An imported binding can restrict a retry, never grant one. Prefer the
      // runtime execution record over mutable checkpoint data when available.
      const worktree = realpathSync(host.root);
      const recorded = task.steps[id].project_binding;
      const project = digest(worktree);
      const pinned = runtimeTasks.get(task).projectBinding;
      const historical = host.recoveryChecks?.get(recoveryBinding(task, host));
      const importedAttempt = recovered.has(task) && !execution;
      const origin = historical?.originalProjectBindings?.[id];
      assert((!pinned || pinned === project) && (!execution || execution.worktree === worktree)
        && (recorded === undefined || recorded === project)
        && (origin === undefined || origin === project)
        && (!importedAttempt || (historical?.source && historical.reconciled === true && origin === project)),
      'Imported attempts must be reconciled in the original worktree');
      assert(safeToRetry && host.reconciled?.has(reconciliationBinding(task, id, host)), 'Unknown side effects must be reconciled before retry');
    }
  }
  for (const id of affected) {
    const step = task.steps[id];
    const previous = step.request_binding;
    if (reconcile.has(id)) {
      step.project_binding = digest(realpathSync(host.root));
      runtimeTasks.get(task).projectBinding = step.project_binding;
      step.effect_state = 'reconciled';
    } else if (step.effect_state === 'none') {
      delete step.project_binding;
    }
    invalidateRecoveryDisposition(task, id, reconcile.has(id));
    step.status = 'pending';
    delete task.steps[id].request_binding;
    event(task, id, 'pending', `${reason} (${source})`);
    if (previous) task.history.at(-1).previous_request_binding = previous;
  }
}

export function encodeTask(task) { return JSON.stringify(task, null, 2) + '\n'; }
export function restoreTask(serialized, registry, inventory) {
  const task = JSON.parse(serialized);
  assert(task.schema_version === 2 && task.id && task.goal && Array.isArray(task.acceptance) && task.acceptance.length, 'Invalid Task Context');
  assert(Boolean(task.workflow_id) !== Boolean(task.skill_id), 'Choose one registered workflow or one existing Skill');
  assert(task.acceptance.every(item => typeof item === 'string' && item.length)
    && new Set(task.acceptance).size === task.acceptance.length, 'Invalid acceptance IDs');
  const shape = createTask({ id: task.id, goal: task.goal, acceptance: task.acceptance, workflow_id: task.workflow_id, skill_id: task.skill_id }, registry, inventory);
  assert(Object.keys(task).every(key => Object.hasOwn(shape, key)) && Object.keys(shape).every(key => Object.hasOwn(task, key)), 'Unexpected or missing Task Context fields');
  for (const name of ['decisions', 'risks', 'permission_refs', 'evidence', 'changes', 'unresolved', 'history', 'next_actions']) assert(Array.isArray(task[name]), `Invalid ${name}`);
  assert(task.scope && Array.isArray(task.scope.files) && Array.isArray(task.scope.modules) && Array.isArray(task.scope.interfaces), 'Invalid scope');
  runtimeTasks.set(task, { session: randomUUID(), stageDispositions: new Map() });
  const workflow = definition(task, registry, inventory);
  assert(task.steps && Object.keys(task.steps).length === workflow.stages.length, 'Invalid step set');
  const effectStates = new Set(['none', 'uncertain', 'known', 'reconciled']);
  for (const stage of workflow.stages) {
    const step = task.steps[stage.id];
    assert(step && states.has(step.status) && Number.isInteger(step.attempts) && step.attempts >= 0 && Array.isArray(step.evidence_ids)
      && (step.effect_state === undefined || effectStates.has(step.effect_state)), 'Invalid step state');
    if (step.status === 'running') step.status = 'interrupted';
  }
  assert(task.evidence.every(e => e && typeof e.id === 'string' && e.id.length
    && validClaims(e.claims)), 'Invalid evidence or claims');
  assert(new Set(task.evidence.map(e => e.id)).size === task.evidence.length, 'Duplicate evidence IDs');
  // No grants, trustedEvidence, capabilities, conditions or runtime commands restored.
  task.next_actions = [];
  const intent = taskBinding(task);
  const outOfIntentFailures = task.evidence
    .filter(item => item.kind === 'test' && item.result === 'fail' && item.task_binding !== intent)
    .map(digest);
  recovered.set(task, { checkpoint: digest(task), import_id: randomUUID(), outOfIntentFailures });
  return task;
}
