import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { assertPrivateGuardState, inspectGuardBaseline, inspectGuardScope, runChangeGuard, validateChangeGuardId } from './change-guard.mjs';
import { ensureDirectory, readJson, withLock, writeJson } from './local-state-files.mjs';

const verificationFile = id => `.repo-doctor/verify/${id}.json`;

function computeWorktreeChangesDigest(root, id, scopeFingerprint) {
  const report = runChangeGuard(root, 'check', { id });
  const changes = (report.changes ?? []).map(item => ({
    path: item.path ?? null,
    original_path: item.original_path ?? null,
    kind: item.kind ?? null,
    preexisting: Boolean(item.preexisting),
    type_changed: Boolean(item.type_changed),
    executable_changed: Boolean(item.executable_changed),
    labels: [...(item.labels ?? [])].sort(),
  })).sort((a, b) => String(a.path).localeCompare(String(b.path)));
  const findings = (report.findings ?? [])
    .filter(item => item.code !== 'configured_git_filters_disabled')
    .map(item => ({ level: item.level, code: item.code, path: item.path ?? null }))
    .sort((a, b) => `${a.level}:${a.code}:${a.path}`.localeCompare(`${b.level}:${b.code}:${b.path}`));
  return createHash('sha256').update(JSON.stringify({
    baseline: runChangeGuard(root, 'status', { id }),
    scopeFingerprint,
    status: report.status,
    changes,
    findings,
  })).digest('hex');
}

export function readWorkflowVerification(root, id) {
  const baseline = inspectGuardBaseline(root, id);
  const record = readJson(root, verificationFile(id), { optional: true });
  if (!baseline || !record) return null;
  if (!/^[a-f0-9]{64}$/.test(record.commandDigest) || !/^[a-f0-9]{64}$/.test(record.fingerprint)
      || (record.treeDigest !== undefined && !/^[a-f0-9]{64}$/.test(record.treeDigest))
      || !['passed', 'failed', 'unverified', 'workspace_changed'].includes(record.status)
      || !(record.exitCode === null || Number.isSafeInteger(record.exitCode))
      || record.status === 'passed' && record.exitCode !== 0) throw new Error('Invalid local verification observation');
  const { fingerprint } = inspectGuardScope(root, baseline.scope);
  const scopeMatched = record.fingerprint === fingerprint;
  const currentTreeDigest = record.treeDigest ? computeWorktreeChangesDigest(root, id, fingerprint) : null;
  const treeMatched = scopeMatched && Boolean(record.treeDigest) && record.treeDigest === currentTreeDigest;
  return {
    status: !treeMatched ? 'stale' : record.status,
    staleReason: !treeMatched ? 'edited_after_verify' : null,
    treeDigestMatched: treeMatched,
    exitCode: record.exitCode,
    commandDigest: record.commandDigest,
    ...(record.treeDigest ? { treeDigest: record.treeDigest } : {}),
  };
}

export function checkWithVerification(root, id) {
  const report = runChangeGuard(root, 'check', { id });
  const verification = readWorkflowVerification(root, id);
  return verification ? { ...report, verification } : report;
}

export function verifyWorkflow(root, id, command, { json = false } = {}) {
  validateChangeGuardId(id);
  assertPrivateGuardState(root, verificationFile(id));
  if (!inspectGuardBaseline(root, id)?.scope.length) throw new Error('A scoped Change Guard baseline is required');
  ensureDirectory(root, '.repo-doctor/verify');
  return withLock(root, verificationFile(id) + '.lock', () => verifyLocked(root, id, command, json));
}

function verifyLocked(root, id, command, json) {
  const baseline = inspectGuardBaseline(root, id);
  if (!baseline?.scope.length) throw new Error('A scoped Change Guard baseline is required');
  const sections = runChangeGuard(root, 'check', { id });
  if (sections.findings.some(item => ['violation', 'warning', 'unknown'].includes(item.level)
      && item.code !== 'configured_git_filters_disabled')) {
    throw new Error('Resolve Change Guard findings before verification');
  }
  if (!command.length || command.some(arg => /[\x00-\x1f\x7f]/.test(arg))) throw new Error('Pass a reviewed executable and arguments after --');
  const before = inspectGuardScope(root, baseline.scope);
  const beforeTreeDigest = computeWorktreeChangesDigest(root, id, before.fingerprint);
  const commandDigest = createHash('sha256').update(JSON.stringify(command)).digest('hex');
  writeJson(root, verificationFile(id), {
    status: 'unverified', exitCode: null, fingerprint: before.fingerprint, treeDigest: beforeTreeDigest, commandDigest,
  });
  // A nested Node test runner otherwise silently skips the requested test files.
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(command[0], command.slice(1), {
    cwd: root, env, stdio: ['ignore', json ? 2 : 'inherit', 'inherit'], timeout: 120000, windowsHide: true,
  });
  const after = inspectGuardScope(root, baseline.scope);
  const afterTreeDigest = computeWorktreeChangesDigest(root, id, after.fingerprint);
  const unchanged = before.fingerprint === after.fingerprint && beforeTreeDigest === afterTreeDigest;
  const status = result.status === 0 ? (unchanged ? 'passed' : 'workspace_changed')
    : result.status === null ? 'unverified' : 'failed';
  const record = {
    status, exitCode: result.status, fingerprint: before.fingerprint,
    treeDigest: beforeTreeDigest,
    commandDigest,
  };
  assertPrivateGuardState(root, verificationFile(id));
  writeJson(root, verificationFile(id), record);
  return { status, exitCode: record.exitCode, commandDigest: record.commandDigest, treeDigest: record.treeDigest };
}
