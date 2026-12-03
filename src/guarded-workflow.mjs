import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { changeGuardPathLabels, inspectGuardBaseline, inspectGuardScope, runChangeGuard, validateChangeGuardId } from './change-guard.mjs';
import { ensureDirectory, readJson, safePath, writeJson } from './local-state-files.mjs';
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
  if (original.aliases.some(relative => protectedPath(relative)
    || original.protectedPaths.some(item => overlap(item, relative)))) {
    throw new Error('A scope path overlaps a protected path');
  }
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

export function readWorkflowVerification(root, id) {
  const baseline = inspectGuardBaseline(root, id);
  const record = readJson(root, verificationFile(id), { optional: true });
  if (!baseline || !record) return null;
  if (!/^[a-f0-9]{64}$/.test(record.commandDigest) || !/^[a-f0-9]{64}$/.test(record.fingerprint)
      || !['passed', 'failed', 'unverified', 'workspace_changed'].includes(record.status)
      || !(record.exitCode === null || Number.isSafeInteger(record.exitCode))
      || record.status === 'passed' && record.exitCode !== 0) throw new Error('Invalid local verification observation');
  const { fingerprint } = inspectGuardScope(root, baseline.scope);
  return {
    status: record.fingerprint !== fingerprint ? 'stale' : record.status,
    exitCode: record.exitCode,
    commandDigest: record.commandDigest,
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
  const result = spawnSync(command[0], command.slice(1), {
    cwd: root, stdio: ['ignore', 'inherit', 'inherit'], timeout: 120000, windowsHide: true,
  });
  const after = inspectGuardScope(root, baseline.scope);
  const status = result.status === 0 ? (before.fingerprint === after.fingerprint ? 'passed' : 'workspace_changed')
    : result.status === null ? 'unverified' : 'failed';
  const record = {
    status, exitCode: result.status, fingerprint: before.fingerprint,
    commandDigest: createHash('sha256').update(JSON.stringify(command)).digest('hex'),
  };
  ensureDirectory(root, '.repo-doctor/verify');
  writeJson(root, verificationFile(id), record);
  return { status, exitCode: record.exitCode, commandDigest: record.commandDigest };
}

export function runGuardedWorkflowCli(args, cwd = process.cwd()) {
  const [action, ...rest] = args;
  if (action === 'verify') {
    const separator = rest.indexOf('--');
    if (separator < 0) throw new Error('Usage: repo-doctor-skills workflow verify --id ID [--root PATH] -- EXECUTABLE [ARG ...]');
    const options = parseOptions(rest.slice(0, separator), { values: ['--root', '--id'] });
    return verifyWorkflow(path.resolve(cwd, options['--root'] ?? '.'), required(options, '--id'), rest.slice(separator + 1));
  }
  if (action !== 'isolate') throw new Error('Usage: repo-doctor-skills workflow isolate --id ID --scope PATH [--root PATH]');
  const options = parseOptions(rest, { values: ['--root', '--id', '--host', '--verify-command', '--shell-policy'], repeat: ['--scope'], flags: ['--snapshot-dirty'] });
  return isolateWorkflow(path.resolve(cwd, options['--root'] ?? '.'), {
    id: required(options, '--id'), scope: options['--scope'],
    host: options['--host'], verifyCommand: options['--verify-command'],
    shellPolicy: options['--shell-policy'],
    snapshotDirty: options['--snapshot-dirty'] === true,
  });
}
