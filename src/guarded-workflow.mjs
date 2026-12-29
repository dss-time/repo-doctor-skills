import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { changeGuardPathLabels, inspectGuardBaseline, inspectGuardScope, runChangeGuard, validateChangeGuardId } from './change-guard.mjs';
import { ensureDirectory, ensurePrivateIgnore, readJson, safePath, writeJson } from './local-state-files.mjs';
import { credentialFindings } from './credential-findings.mjs';
import { parseOptions, required } from './state-cli-options.mjs';

export function withinScope(relative, scope) {
  return scope.some(base => relative === base || relative.startsWith(base + '/'));
}

export function protectedPath(relative) {
  return relative.split('/').some(part => ['.git', '.codex', '.claude', '.cursor', '.repo-doctor'].includes(part.toLowerCase()))
    || changeGuardPathLabels(relative).some(label => label === 'sensitive_configuration' || label === 'dependency')
    || /(?:^|\/)(?:[^/]*\.lock|packages\.lock\.json|Package\.resolved)$/i.test(relative);
}

function git(root, args, allowed = [0], protocol = '') {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  Object.assign(env, { GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: protocol, GIT_TERMINAL_PROMPT: '0' });
  const result = spawnSync('git', ['--no-pager', '-c', 'core.fsmonitor=false', ...args], {
    cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024,
  });
  if (!allowed.includes(result.status)) throw new Error(result.error?.code === 'ENOENT' ? 'Git is unavailable' : 'Git could not prepare an isolated worktree');
  return result.stdout;
}

function snapshotFiles(root, head, paths, scope) {
  if (paths.some(relative => !scope.includes(relative) || protectedPath(relative))
      || git(root, ['--literal-pathspecs', 'ls-files', '-u', '--', ...paths]).length) {
    throw new Error('Snapshot requires explicitly scoped, unprotected and conflict-free files');
  }
  return paths.map(relative => {
    if (git(root, ['cat-file', '-t', `${head}:${relative}`]).trim() !== 'blob') {
      throw new Error('Snapshot requires existing tracked files');
    }
    const filename = safePath(root, relative);
    const stat = lstatSync(filename);
    if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw new Error('Snapshot requires bounded regular files');
    const bytes = readFileSync(filename);
    if (bytes.includes(0) || credentialFindings(bytes.toString('utf8')).length) {
      throw new Error('Snapshot requires text files without possible credentials');
    }
    return { relative, bytes, executable: Boolean(stat.mode & 0o111) };
  });
}

function gitIsolationSettings(root, noHooks) {
  const keys = git(root, ['config', '--null', '--name-only', '--get-regexp', '^filter\\..*\\.(smudge|process|clean)$'], [0, 1]);
  const drivers = new Set(keys.split('\0').filter(Boolean).map(key => key.slice(0, key.lastIndexOf('.'))));
  return ['-c', `core.hooksPath=${noHooks}`, '-c', 'submodule.recurse=false',
    ...[...drivers].flatMap(driver => ['-c', driver + '.smudge=', '-c', driver + '.clean=', '-c', driver + '.process=', '-c', driver + '.required=false'])];
}

function createCandidate(root, worktree, noHooks, head, files) {
  git(root, [...gitIsolationSettings(root, noHooks), 'clone', '--shared', '--no-checkout', '--', root, worktree], [0], 'file');
  const settings = gitIsolationSettings(worktree, noHooks);
  git(worktree, [...settings, 'checkout', '--detach', head]);
  git(worktree, [...settings, 'remote', 'remove', 'origin']);
  if (!files.length) return;
  for (const { relative, bytes, executable } of files) {
    const destination = safePath(worktree, relative);
    if (!lstatSync(destination).isFile()) throw new Error('Snapshot target is not a regular file');
    writeFileSync(destination, bytes);
    chmodSync(destination, executable ? 0o755 : 0o644);
  }
  git(worktree, [...settings, '--literal-pathspecs', 'add', '--', ...files.map(file => file.relative)]);
  git(worktree, [...settings, '-c', 'user.name=Repo Doctor', '-c', 'user.email=repo-doctor@example.invalid',
    '-c', 'commit.gpgSign=false', 'commit', '--allow-empty', '-m', 'Approved temporary workspace snapshot']);
}

function assertUnprotected(observed) {
  if (observed.aliases.some(relative => protectedPath(relative)
    || observed.protectedPaths.some(item => withinScope(relative, [item]) || withinScope(item, [relative])))) {
    throw new Error('A scope path overlaps a protected path');
  }
}

export async function isolateWorkflow(root, { id, scope, host, verifyCommand, shellPolicy, snapshotDirty = false }) {
  validateChangeGuardId(id);
  if (shellPolicy !== undefined && !host) throw new Error('--shell-policy requires --host');
  if (!scope?.length) throw new Error('Provide at least one authorized --scope path');
  root = realpathSync(root);
  const original = inspectGuardScope(root, scope);
  if (!/^[a-f0-9]{40,64}$/.test(original.head) || original.findings.length) {
    throw new Error('The original Git state or scope could not be verified');
  }
  const overlap = (left, right) => withinScope(left, [right]) || withinScope(right, [left]);
  assertUnprotected(original);
  const overlapping = [...new Set(original.dirtyPaths.filter(relative => original.aliases.some(item => overlap(item, relative))))];
  if (overlapping.length && !snapshotDirty) {
    throw new Error('The selected scope overlaps preexisting work. Specify exact files and use --snapshot-dirty only with authorization to reproduce those edits');
  }
  const files = overlapping.length ? snapshotFiles(root, original.head, overlapping, scope) : [];
  if (files.length && inspectGuardScope(root, scope).fingerprint !== original.fingerprint) {
    throw new Error('The original worktree changed during snapshot capture');
  }
  const checkoutRoot = mkdtempSync(path.join(tmpdir(), 'repo-doctor-fix-'));
  const noHooks = path.join(checkoutRoot, 'no-hooks');
  mkdirSync(noHooks);
  const worktree = path.join(checkoutRoot, 'worktree');
  try {
    createCandidate(root, worktree, noHooks, original.head, files);
    const prepared = host
      ? (await import('./guard-hooks.mjs')).installGuardHooks(worktree, { host, id, scope, verifyCommand, shellPolicy })
      : null;
    const baseline = prepared?.baseline ?? runChangeGuard(worktree, 'begin', { id, scope });
    const recorded = inspectGuardBaseline(worktree, id);
    if (baseline.status !== 'baseline_created' || baseline.findings.length
        || recorded?.dirtyPaths.some(relative => relative !== prepared?.config)) {
      throw new Error('Change Guard could not establish a clean baseline');
    }
    writeJson(worktree, '.repo-doctor/isolation.json', {
      schema_version: 1,
      id,
      originalRoot: root,
      originalHead: original.head,
      candidateBaselineHead: baseline.head,
      scope,
      snapshotPaths: overlapping,
      hookConfig: prepared?.config ?? null,
    });
    return {
      status: 'isolated', id, worktree, head: original.head, scope, baseline,
      ...(files.length ? { snapshot: { head: baseline.head, paths: overlapping } } : {}),
      ...(prepared ? { hookConfig: prepared.config, shellPolicy: prepared.shellPolicy } : {}),
    };
  } catch (error) {
    throw new Error(`${error.message}. Any candidate data is at ${worktree}`);
  }
}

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
  const treeMatched = scopeMatched && (!record.treeDigest || record.treeDigest === currentTreeDigest);
  return {
    status: !treeMatched ? 'stale' : record.status,
    staleReason: !treeMatched ? 'edited_after_verify' : null,
    treeDigestMatched: treeMatched,
    exitCode: record.exitCode,
    commandDigest: record.commandDigest,
    ...(record.treeDigest ? { treeDigest: record.treeDigest } : {}),
  };
}

export function verifyWorkflow(root, id, command) {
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
  const result = spawnSync(command[0], command.slice(1), {
    cwd: root, stdio: ['ignore', 'inherit', 'inherit'], timeout: 120000, windowsHide: true,
  });
  const after = inspectGuardScope(root, baseline.scope);
  const afterTreeDigest = computeWorktreeChangesDigest(root, id, after.fingerprint);
  const unchanged = before.fingerprint === after.fingerprint && beforeTreeDigest === afterTreeDigest;
  const status = result.status === 0 ? (unchanged ? 'passed' : 'workspace_changed')
    : result.status === null ? 'unverified' : 'failed';
  const record = {
    status, exitCode: result.status, fingerprint: before.fingerprint,
    treeDigest: beforeTreeDigest,
    commandDigest: createHash('sha256').update(JSON.stringify(command)).digest('hex'),
  };
  ensureDirectory(root, '.repo-doctor/verify');
  writeJson(root, verificationFile(id), record);
  return { status, exitCode: record.exitCode, commandDigest: record.commandDigest, treeDigest: record.treeDigest };
}

function discoverIsolatedCandidate(originalRoot, id, explicitWorktree) {
  if (explicitWorktree) {
    const resolved = realpathSync(explicitWorktree);
    const meta = readJson(resolved, '.repo-doctor/isolation.json', { optional: true });
    if (meta && (meta.id !== id || (meta.originalRoot && realpathSync(meta.originalRoot) !== originalRoot))) {
      throw new Error('Candidate worktree does not belong to this repository and task ID');
    }
    return { worktree: resolved, meta };
  }
  const tempRoot = tmpdir();
  const candidates = [];
  for (const name of readdirSync(tempRoot)) {
    if (!name.startsWith('repo-doctor-fix-')) continue;
    const container = path.join(tempRoot, name);
    const candidate = path.join(container, 'worktree');
    try {
      if (lstatSync(container).isSymbolicLink() || !existsSync(candidate) || lstatSync(candidate).isSymbolicLink()) continue;
      const meta = readJson(candidate, '.repo-doctor/isolation.json', { optional: true });
      if (!meta || meta.id !== id || !meta.originalRoot) continue;
      if (realpathSync(meta.originalRoot) !== originalRoot) continue;
      candidates.push({ worktree: realpathSync(candidate), meta, mtimeMs: statSync(candidate).mtimeMs });
    } catch {
      /* Ignore unreadable or stale temp folders from unrelated runs. */
    }
  }
  if (!candidates.length) {
    throw new Error(`No isolated worktree found for task ${JSON.stringify(id)}; pass --worktree PATH`);
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return { worktree: candidates[0].worktree, meta: candidates[0].meta };
}

function runGitWithInput(cwd, args, input, extraEnv = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  Object.assign(env, {
    GIT_OPTIONAL_LOCKS: '0',
    GIT_NO_LAZY_FETCH: '1',
    GIT_ALLOW_PROTOCOL: '',
    GIT_TERMINAL_PROMPT: '0',
    ...extraEnv,
  });
  return spawnSync('git', ['--no-pager', '-c', 'core.fsmonitor=false', ...args], {
    cwd,
    env,
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
    encoding: 'utf8',
    timeout: 60000,
    maxBuffer: 8 * 1024 * 1024,
  });
}

export function applyIsolatedWorkflow(root, {
  id,
  worktree: explicitWorktree = null,
  apply = false,
  allowUnverified = false,
}) {
  validateChangeGuardId(id);
  const resolvedRoot = realpathSync(root);
  const { worktree: candidateWorktree, meta } = discoverIsolatedCandidate(resolvedRoot, id, explicitWorktree);
  const baseline = inspectGuardBaseline(candidateWorktree, id);
  if (!baseline?.scope?.length) {
    throw new Error('Candidate worktree is missing a valid scoped Change Guard baseline');
  }

  const rootHead = git(resolvedRoot, ['rev-parse', 'HEAD']).trim();
  const candidateHead = git(candidateWorktree, ['rev-parse', 'HEAD']).trim();
  const expectedOriginalHead = meta?.originalHead ?? candidateHead;
  if (rootHead !== expectedOriginalHead) {
    throw new Error('Original repository HEAD changed since isolation; inspect and merge the candidate diff manually');
  }
  const candidateBaseCommit = meta?.candidateBaselineHead || candidateHead;

  const guardReport = runChangeGuard(candidateWorktree, 'check', { id });
  const hasBlockingFinding = (guardReport.findings ?? []).some(item =>
    (item.level === 'violation' || (item.level === 'unknown' && item.code !== 'configured_git_filters_disabled'))
    || item.code === 'preexisting_change_touched'
    || item.code === 'dependency_changed'
    || item.code === 'sensitive_configuration_changed');
  if (hasBlockingFinding) {
    throw new Error('Candidate worktree has unresolved Change Guard findings; resolve violations before applying');
  }

  const verification = readWorkflowVerification(candidateWorktree, id);
  const verificationStatus = verification?.status ?? 'not_recorded';
  if (!allowUnverified && (verificationStatus !== 'passed' || !verification?.treeDigestMatched)) {
    const reason = verificationStatus === 'stale'
      ? 'files were edited after verification (stale / edited_after_verify)'
      : `verification status is ${JSON.stringify(verificationStatus)}`;
    throw new Error(`Refusing to backport unverified candidate (${reason}). Run "workflow verify" first or pass --allow-unverified`);
  }

  const hookConfigRel = meta?.hookConfig ?? null;
  const candidateChanges = (guardReport.changes ?? []).filter(item => item.path && item.path !== hookConfigRel);
  const changedPaths = [...new Set(candidateChanges.flatMap(item =>
    [item.path, item.original_path].filter(Boolean)))].sort();

  for (const rel of changedPaths) {
    if (!withinScope(rel, baseline.scope) || protectedPath(rel)) {
      throw new Error(`Candidate change ${JSON.stringify(rel)} is outside scope or touches a protected path`);
    }
    // Validate destination path does not traverse a symlink in the original worktree.
    safePath(resolvedRoot, rel);
  }

  if (!changedPaths.length) {
    return {
      schema_version: 1,
      status: 'no_changes',
      id,
      worktree: candidateWorktree,
      applied: false,
      verification_status: verificationStatus,
      changed_paths: [],
      patch_file: null,
    };
  }

  const noHooks = path.join(path.dirname(candidateWorktree), 'no-hooks');
  const tempIndex = path.join(path.dirname(candidateWorktree), `patch-index-${process.pid}-${Date.now()}`);
  const realIndex = path.join(candidateWorktree, '.git', 'index');
  let patchText = '';
  try {
    if (existsSync(realIndex)) copyFileSync(realIndex, tempIndex);
    const stageTemp = runGitWithInput(
      candidateWorktree,
      ['-c', `core.hooksPath=${noHooks}`, '--literal-pathspecs', 'add', '-A', '--', ...changedPaths],
      '',
      { GIT_INDEX_FILE: tempIndex },
    );
    if (stageTemp.status !== 0) {
      throw new Error(`Could not stage candidate paths in temporary index: ${stageTemp.stderr.trim()}`);
    }
    const diffRun = runGitWithInput(
      candidateWorktree,
      [
        '-c', `core.hooksPath=${noHooks}`,
        'diff', '--cached', '--binary', '--no-color', '--no-ext-diff',
        '--src-prefix=a/', '--dst-prefix=b/',
        candidateBaseCommit, '--', ...changedPaths,
      ],
      '',
      { GIT_INDEX_FILE: tempIndex },
    );
    if (diffRun.status !== 0) {
      throw new Error(`Could not extract scoped diff from isolated candidate worktree: ${diffRun.stderr.trim()}`);
    }
    patchText = diffRun.stdout;
  } finally {
    try { if (existsSync(tempIndex)) unlinkSync(tempIndex); } catch { /* ignore cleanup */ }
  }

  if (!patchText.trim()) {
    return {
      schema_version: 1,
      status: 'no_changes',
      id,
      worktree: candidateWorktree,
      applied: false,
      verification_status: verificationStatus,
      changed_paths: [],
      patch_file: null,
    };
  }
  if (credentialFindings(patchText).length) {
    throw new Error('Candidate diff contains possible credentials; redact before backporting');
  }

  // The candidate does not inherit changes to the original project's local policy.
  const checkDestination = () => {
    const current = inspectGuardScope(resolvedRoot, changedPaths);
    if (current.head !== expectedOriginalHead || current.findings.length) {
      throw new Error('Original repository HEAD or destination scope could not be verified');
    }
    assertUnprotected(current);
  };
  checkDestination();
  const checkApply = runGitWithInput(
    resolvedRoot,
    ['apply', '--check', '--whitespace=nowarn', '-'],
    patchText,
  );
  const cleanHunks = checkApply.status === 0;

  if (!cleanHunks) {
    if (!apply) {
      return {
        schema_version: 1,
        status: 'preview_conflict',
        id,
        worktree: candidateWorktree,
        applied: false,
        verification_status: verificationStatus,
        changed_paths: changedPaths,
        patch_file: null,
      };
    }
    ensureDirectory(resolvedRoot, '.repo-doctor');
    ensurePrivateIgnore(resolvedRoot);
    ensureDirectory(resolvedRoot, '.repo-doctor/patches');
    const patchRel = `.repo-doctor/patches/${id}.patch`;
    writeFileSync(safePath(resolvedRoot, patchRel), patchText, { mode: 0o600 });
    return {
      schema_version: 1,
      status: 'conflict_saved_patch',
      id,
      worktree: candidateWorktree,
      applied: false,
      verification_status: verificationStatus,
      changed_paths: changedPaths,
      patch_file: patchRel,
    };
  }

  if (!apply) {
    return {
      schema_version: 1,
      status: 'preview_clean',
      id,
      worktree: candidateWorktree,
      applied: false,
      verification_status: verificationStatus,
      changed_paths: changedPaths,
      patch_file: null,
    };
  }

  const rootIndexPath = path.join(resolvedRoot, '.git', 'index');
  const indexBefore = existsSync(rootIndexPath) ? readFileSync(rootIndexPath) : null;
  checkDestination();
  const performApply = runGitWithInput(
    resolvedRoot,
    ['apply', '--whitespace=nowarn', '-'],
    patchText,
  );
  if (performApply.status !== 0) {
    throw new Error('Failed to apply verified patch to original worktree');
  }
  if (indexBefore) {
    const indexAfter = readFileSync(rootIndexPath);
    if (!indexBefore.equals(indexAfter)) {
      throw new Error('Unexpected Git index mutation detected after patch apply');
    }
  }
  return {
    schema_version: 1,
    status: 'applied',
    id,
    worktree: candidateWorktree,
    applied: true,
    verification_status: verificationStatus,
    changed_paths: changedPaths,
    patch_file: null,
  };
}

export function runGuardedWorkflowCli(args, cwd = process.cwd()) {
  const [action, ...rest] = args;
  if (action === 'verify') {
    const separator = rest.indexOf('--');
    if (separator < 0) throw new Error('Usage: repo-doctor-skills workflow verify --id ID [--root PATH] -- EXECUTABLE [ARG ...]');
    const options = parseOptions(rest.slice(0, separator), { values: ['--root', '--id'] });
    return verifyWorkflow(path.resolve(cwd, options['--root'] ?? '.'), required(options, '--id'), rest.slice(separator + 1));
  }
  if (action === 'apply') {
    const options = parseOptions(rest, {
      values: ['--root', '--id', '--worktree'],
      flags: ['--apply', '--allow-unverified'],
    });
    return applyIsolatedWorkflow(path.resolve(cwd, options['--root'] ?? '.'), {
      id: required(options, '--id'),
      worktree: options['--worktree'] ? path.resolve(cwd, options['--worktree']) : null,
      apply: options['--apply'] === true,
      allowUnverified: options['--allow-unverified'] === true,
    });
  }
  if (action !== 'isolate') throw new Error('Usage: repo-doctor-skills workflow (isolate|verify|apply) --id ID [--root PATH]');
  const options = parseOptions(rest, { values: ['--root', '--id', '--host', '--verify-command', '--shell-policy'], repeat: ['--scope'], flags: ['--snapshot-dirty'] });
  return isolateWorkflow(path.resolve(cwd, options['--root'] ?? '.'), {
    id: required(options, '--id'), scope: options['--scope'],
    host: options['--host'], verifyCommand: options['--verify-command'],
    shellPolicy: options['--shell-policy'],
    snapshotDirty: options['--snapshot-dirty'] === true,
  });
}
