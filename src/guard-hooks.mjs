import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertPrivateGuardState, inspectGuardBaseline, inspectGuardScope, runChangeGuard, validateChangeGuardId } from './change-guard.mjs';
import { ensureDirectory, ensurePrivateIgnore, maxStateBytes, readJson, safePath, withLock, writeJson } from './local-state-files.mjs';
import { protectedPath, readWorkflowVerification, withinScope } from './guarded-workflow.mjs';
import { parseOptions, required } from './state-cli-options.mjs';
import { formatScarContextAlert, matchRepoScars } from './repo-scars.mjs';
import { buildVerificationReceipt, renderVerificationReceipt } from './verification-receipt.mjs';

const hostFiles = { codex: '.codex/hooks.json', claude: '.claude/settings.local.json', cursor: '.cursor/hooks.json' };
const cursorEvents = ['preToolUse', 'postToolUse', 'stop'];
const otherEvents = ['PreToolUse', 'PostToolUse', 'Stop'];
const shellTools = new Set(['Bash', 'Shell']);
const structuredTools = new Set(['Write', 'Edit', 'MultiEdit', 'ApplyPatch', 'apply_patch', 'NotebookEdit', 'Delete']);
const matchers = {
  codex: 'Bash|apply_patch|Edit|Write|mcp__.*',
  claude: 'Bash|Edit|Write|MultiEdit|NotebookEdit|mcp__.*',
  cursor: 'Shell|Write|Delete|MCP:.*',
};

const hookRoot = '.repo-doctor/hooks';
const configuredFile = (id, host) => `${hookRoot}/${id}-${host}.json`;
const matchesPath = (relative, paths) => withinScope(relative, paths)
  || paths.some(candidate => withinScope(candidate, [relative]));
const orderedSet = items => [...new Set(items)].sort();
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
export const shellPolicies = Object.freeze(['strict', 'verify-and-readonly', 'advisory']);
const shellPolicySet = new Set(shellPolicies);

function normalizeShellPolicy(value) {
  if (value === undefined || value === null) return 'strict';
  if (typeof value !== 'string' || !shellPolicySet.has(value)) {
    throw new Error(`Unsupported --shell-policy ${JSON.stringify(value)}. Choose strict, verify-and-readonly, or advisory`);
  }
  return value;
}

function samePolicyState(left, right) {
  if (!left || !right) return false;
  return left.head === right.head
    && same(left.scope, right.scope)
    && (left.verifyCommand ?? null) === (right.verifyCommand ?? null)
    && (left.shellPolicy ?? 'strict') === (right.shellPolicy ?? 'strict');
}

function tokenizeStrictShellCommand(command) {
  if (typeof command !== 'string' || !command.trim() || /[\x00-\x1f\x7f]/.test(command)) return null;
  const tokens = [];
  let current = '';
  let active = false;
  let quote = null;
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    if (quote === "'") {
      if (ch === "'") quote = null;
      else current += ch;
      continue;
    }
    if (quote === '"') {
      if (ch === '"') quote = null;
      else if (ch === '$' || ch === '`' || ch === '\\') return null;
      else current += ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (active) { tokens.push(current); current = ''; active = false; }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      active = true;
      continue;
    }
    if (';|&><()$\\`'.includes(ch) || (!active && (ch === '#' || ch === '~'))) return null;
    current += ch;
    active = true;
  }
  if (quote !== null) return null;
  if (active) tokens.push(current);
  return tokens.length ? tokens : null;
}

function safeReadOnlyArgPath(root, toolCwd, candidate) {
  if (!candidate || candidate === '-') return true;
  if (candidate.startsWith('~') || path.isAbsolute(candidate) || /[\u0000-\u001f\u007f]/.test(candidate)
      || candidate.split(/[\\/]/).includes('..')) return false;
  try {
    const absolute = path.resolve(toolCwd, candidate);
    const relative = path.relative(root, absolute).split(path.sep).join('/');
    if (relative === '..' || relative.startsWith('../') || path.isAbsolute(relative)) return false;
    if (!relative || relative === '.') return true;
    const checked = safePath(root, relative);
    try {
      const stat = lstatSync(checked);
      if (stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory())) return false;
      const realRelative = path.relative(root, realpathSync.native(checked)).split(path.sep).join('/');
      if (realRelative === '..' || realRelative.startsWith('../') || path.isAbsolute(realRelative)) return false;
      return !protectedPath(realRelative);
    } catch (error) {
      if (error.code === 'ENOENT') return !protectedPath(relative);
      return false;
    }
  } catch {
    return false;
  }
}

const readOnlyGitSubcommands = new Set(['status', 'diff', 'log', 'show', 'rev-parse', 'ls-files', 'grep']);
const forbiddenGitFlags = new Set(['-c', '-C', '--git-dir', '--work-tree', '--exec-path', '--config-env', '--output', '-o', '--ext-diff', '--textconv', '--exec', '--paginate', '--open-files-in-pager']);
const readOnlyFsCommands = new Set(['ls', 'cat', 'head', 'tail', 'wc', 'stat', 'file', 'tree', 'pwd']);
const readOnlySearchCommands = new Set(['rg', 'grep']);
const readOnlyCliPairs = new Set([
  'change:check', 'change:status', 'skills:lint', 'skills:audit', 'project:check', 'task:list', 'installations:check', 'scars:list', 'scars:match',
]);

export function isSafeReadOnlyShellCommand(command, root, toolCwd = root) {
  const tokens = tokenizeStrictShellCommand(command);
  if (!tokens) return false;
  const [program, ...args] = tokens;
  if (program === 'git') {
    let index = 0;
    while (index < args.length && args[index].startsWith('-')) {
      if (args[index] !== '--no-pager') return false;
      index += 1;
    }
    const subcommand = args[index];
    if (!readOnlyGitSubcommands.has(subcommand)) return false;
    let afterSeparator = false;
    for (const arg of args.slice(index + 1)) {
      if (!afterSeparator && arg === '--') { afterSeparator = true; continue; }
      if (!afterSeparator && arg.startsWith('-')) {
        const flagName = arg.split('=', 1)[0];
        if (forbiddenGitFlags.has(flagName)) return false;
        continue;
      }
      if (afterSeparator && !safeReadOnlyArgPath(root, toolCwd, arg)) return false;
      if (!afterSeparator && (arg.startsWith('/') || arg.split(/[\\/]/).includes('..'))) return false;
    }
    return true;
  }
  if (readOnlySearchCommands.has(program)) {
    const flagsWithValue = program === 'rg'
      ? new Set(['-g', '--glob', '--iglob', '-t', '--type', '-T', '--type-not', '-m', '--max-count', '-A', '-B', '-C', '--context', '-e', '--regexp', '-f', '--file', '--max-depth', '--sort', '--sortr'])
      : new Set(['-m', '--max-count', '-A', '-B', '-C', '-e', '--regexp', '-f', '--file', '--include', '--exclude', '--exclude-dir']);
    let expectValue = null;
    let hasPattern = false;
    let afterSeparator = false;
    for (const arg of args) {
      if (expectValue) {
        if ((expectValue === '-f' || expectValue === '--file') && !safeReadOnlyArgPath(root, toolCwd, arg)) return false;
        if (expectValue === '-e' || expectValue === '--regexp' || expectValue === '-f' || expectValue === '--file') hasPattern = true;
        expectValue = null;
        continue;
      }
      if (!afterSeparator && arg === '--') { afterSeparator = true; continue; }
      if (!afterSeparator && arg.startsWith('-')) {
        const flagName = arg.split('=', 1)[0];
        if (['--pre', '--pre-glob', '--hostname-bin', '--hyperlink-format', '-z', '--search-zip'].includes(flagName)) return false;
        if (arg.includes('=')) {
          const [, value] = arg.split(/=(.*)/s);
          if ((flagName === '-f' || flagName === '--file') && !safeReadOnlyArgPath(root, toolCwd, value)) return false;
          if (flagName === '-e' || flagName === '--regexp' || flagName === '-f' || flagName === '--file') hasPattern = true;
        } else if (flagsWithValue.has(flagName)) {
          expectValue = flagName;
        }
        continue;
      }
      if (!hasPattern && !args.includes('--files')) {
        hasPattern = true;
        continue;
      }
      if (!safeReadOnlyArgPath(root, toolCwd, arg)) return false;
    }
    return expectValue === null;
  }
  if (readOnlyFsCommands.has(program)) {
    if (program === 'pwd') return args.length === 0;
    const flagsWithValue = new Set(['-n', '-c', '-L', '-I', '-P']);
    let expectValue = false;
    let afterSeparator = false;
    for (const arg of args) {
      if (expectValue) { expectValue = false; continue; }
      if (!afterSeparator && arg === '--') { afterSeparator = true; continue; }
      if (!afterSeparator && arg.startsWith('-')) {
        const flagName = arg.split('=', 1)[0];
        if (program === 'tree' && (flagName === '-o' || flagName === '--output')) return false;
        if (!arg.includes('=') && flagsWithValue.has(flagName)) expectValue = true;
        continue;
      }
      if (!safeReadOnlyArgPath(root, toolCwd, arg)) return false;
    }
    return !expectValue;
  }
  if (program === 'repo-doctor-skills') {
    if (args.length === 1 && (args[0] === '--version' || args[0] === '--help')) return true;
    return args.length >= 2 && readOnlyCliPairs.has(`${args[0]}:${args[1]}`);
  }
  return false;
}

function shellArgument(value) {
  // The hook is a POSIX command. A shell argument must remain one literal token.
  if (/[\r\n\0]/.test(value)) throw new Error('Unsupported Hook path or argument');
  return "'" + value.replaceAll("'", "'\"'\"'") + "'";
}

export function hookCommand(host, event, root, id, head, scope, platform = process.platform) {
  if (platform === 'win32') {
    const args = [process.execPath, fileURLToPath(new URL('./guard-hooks.mjs', import.meta.url)), host, event, root, id, ...scope];
    return args.map(value => {
      if (/["%!?\r\n\0]/.test(value)) throw new Error('Unsupported Windows Hook argument');
      return '"' + value + '"';
    }).join(' ');
  }
  const launcher = fileURLToPath(new URL('./guard-hook-launcher.sh', import.meta.url));
  return ['bash', ...[launcher, host, event, root, id, head, ...scope].map(shellArgument)].join(' ');
}

function requireRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a JSON object in Hook configuration');
  return value;
}

function isRepoDoctorHookCommand(command) {
  return /guard-hook-launcher\.sh|guard-hooks\.mjs/.test(command ?? '');
}

function parseCommandTokens(command) {
  const tokens = [];
  const pattern = /'((?:[^']|'"'"')*)'|"([^"]*)"|(\S+)/g;
  for (const match of command.matchAll(pattern)) {
    if (match[1] !== undefined) tokens.push(match[1].replaceAll("'\"'\"'", "'"));
    else if (match[2] !== undefined) tokens.push(match[2]);
    else tokens.push(match[3]);
  }
  return tokens;
}

function hookCommandId(command) {
  if (!isRepoDoctorHookCommand(command)) return null;
  const tokens = parseCommandTokens(command);
  const scriptIndex = tokens.findIndex(token => isRepoDoctorHookCommand(token));
  return scriptIndex >= 0 ? tokens[scriptIndex + 4] ?? null : null;
}

function removeRepoDoctorHandlers(host, hostConfig, id) {
  const events = host === 'cursor' ? cursorEvents : otherEvents;
  const hooks = requireRecord(hostConfig.hooks ?? {});
  const nextHooks = { ...hooks };
  let removedHandlers = 0;
  for (const event of events) {
    if (!Object.hasOwn(hooks, event)) continue;
    const handlers = hooks[event];
    if (!Array.isArray(handlers)) throw new Error(`Invalid Hook handlers for ${event}`);
    const kept = [];
    for (const entry of handlers) {
      if (host === 'cursor') {
        if (isRepoDoctorHookCommand(entry?.command)) {
          const foundId = hookCommandId(entry.command);
          if (id && foundId && foundId !== id) {
            throw new Error('A Repo Doctor Hook locks a different task ID; pass that --id or omit --id to uninstall');
          }
          removedHandlers += 1;
          continue;
        }
        kept.push(entry);
        continue;
      }
      if (Array.isArray(entry?.hooks)) {
        const remainingNested = [];
        for (const nested of entry.hooks) {
          if (isRepoDoctorHookCommand(nested?.command)) {
            const foundId = hookCommandId(nested.command);
            if (id && foundId && foundId !== id) {
              throw new Error('A Repo Doctor Hook locks a different task ID; pass that --id or omit --id to uninstall');
            }
            removedHandlers += 1;
            continue;
          }
          remainingNested.push(nested);
        }
        if (remainingNested.length) kept.push({ ...entry, hooks: remainingNested });
        continue;
      }
      if (isRepoDoctorHookCommand(entry?.command)) {
        const foundId = hookCommandId(entry.command);
        if (id && foundId && foundId !== id) {
          throw new Error('A Repo Doctor Hook locks a different task ID; pass that --id or omit --id to uninstall');
        }
        removedHandlers += 1;
        continue;
      }
      kept.push(entry);
    }
    if (kept.length) nextHooks[event] = kept;
    else delete nextHooks[event];
  }
  const nextConfig = { ...hostConfig, hooks: nextHooks };
  return { nextConfig, removedHandlers };
}

function matchingStateFiles(root, host, id) {
  const hookDir = safePath(root, hookRoot);
  if (!existsSync(hookDir)) return [];
  if (id) {
    const file = configuredFile(id, host);
    return existsSync(safePath(root, file)) ? [file] : [];
  }
  const suffix = `-${host}.json`;
  return readdirSync(hookDir).sort()
    .filter(name => name.endsWith(suffix))
    .map(name => `${hookRoot}/${name}`);
}

export function uninstallGuardHooks(root, { host, id = null }) {
  if (!Object.hasOwn(hostFiles, host)) throw new Error('Choose a Hook host: codex, claude, or cursor');
  if (id !== null && id !== undefined) validateChangeGuardId(id);
  root = realpathSync.native(root);
  const filename = hostFiles[host];
  const rawHostConfig = readJson(root, filename, { optional: true });
  const originalConfig = rawHostConfig ? requireRecord(rawHostConfig) : null;
  const { nextConfig, removedHandlers } = originalConfig
    ? removeRepoDoctorHandlers(host, originalConfig, id ?? null)
    : { nextConfig: null, removedHandlers: 0 };
  const stateFiles = matchingStateFiles(root, host, id ?? null);
  if (!removedHandlers && !stateFiles.length) {
    return { status: 'not_installed', host, config: filename, id: id ?? null, removedHandlers: 0, removedStateFiles: [] };
  }
  ensureDirectory(root, '.repo-doctor');
  ensureDirectory(root, hookRoot);
  return withLock(root, `${hookRoot}/install-${host}.lock`, () => {
    const current = readJson(root, filename, { optional: true });
    if (!same(current ?? null, originalConfig)) {
      throw new Error('Hook configuration changed during uninstallation. Inspect it before retrying');
    }
    if (originalConfig && !same(nextConfig, originalConfig)) {
      writeJson(root, filename, nextConfig);
    }
    const removedStateFiles = [];
    for (const file of stateFiles) {
      const full = safePath(root, file);
      if (existsSync(full)) {
        rmSync(full, { force: true });
        removedStateFiles.push(file);
      }
    }
    return { status: 'uninstalled', host, config: filename, id: id ?? null, removedHandlers, removedStateFiles };
  });
}

export function updateGuardHooks(root, { host, id, scope = null, verifyCommand, clearVerifyCommand = false, shellPolicy }) {
  if (!Object.hasOwn(hostFiles, host)) throw new Error('Choose a Hook host: codex, claude, or cursor');
  validateChangeGuardId(id);
  if (clearVerifyCommand && verifyCommand !== undefined) {
    throw new Error('Choose either --verify-command or --clear-verify-command, not both');
  }
  if (shellPolicy !== undefined) normalizeShellPolicy(shellPolicy);
  if (!clearVerifyCommand && verifyCommand === undefined && shellPolicy === undefined && (!scope || !scope.length)) {
    throw new Error('Provide --verify-command, --clear-verify-command, or --shell-policy to update the Hook policy');
  }
  root = realpathSync.native(root);
  const stateFile = configuredFile(id, host);
  const previous = readJson(root, stateFile, { optional: true });
  if (!previous) {
    throw new Error('No Repo Doctor Hook is installed for this host and task ID; run hooks install first');
  }
  const baseline = inspectGuardBaseline(root, id);
  if (!baseline) {
    throw new Error('Baseline is missing for this task ID; run hooks uninstall and reinstall');
  }
  if (scope?.length && !same(orderedSet(scope), baseline.scope)) {
    throw new Error('Cannot change --scope on an existing baseline; run hooks uninstall and reinstall with a new --id to preserve the original baseline');
  }
  const nextVerifyCommand = clearVerifyCommand
    ? null
    : verifyCommand !== undefined
      ? verifyCommand
      : previous.verifyCommand ?? null;
  const nextShellPolicy = shellPolicy !== undefined
    ? normalizeShellPolicy(shellPolicy)
    : previous.shellPolicy ?? 'strict';
  const nextState = { ...previous, verifyCommand: nextVerifyCommand, shellPolicy: nextShellPolicy };
  return withLock(root, `${hookRoot}/install-${host}.lock`, () => {
    const current = readJson(root, stateFile, { optional: true });
    if (!same(current, previous)) {
      throw new Error('Hook policy changed during update. Inspect it before retrying');
    }
    const changed = !samePolicyState(nextState, previous);
    if (changed) writeJson(root, stateFile, nextState);
    return {
      status: changed ? 'updated' : 'unchanged',
      host,
      config: hostFiles[host],
      id,
      scope: nextState.scope,
      verifyCommand: nextState.verifyCommand,
      shellPolicy: nextState.shellPolicy,
    };
  });
}

export function installGuardHooks(root, { host, id, scope, verifyCommand, shellPolicy }) {
  if (!Object.hasOwn(hostFiles, host)) throw new Error('Choose a Hook host: codex, claude, or cursor');
  validateChangeGuardId(id);
  const resolvedShellPolicy = normalizeShellPolicy(shellPolicy);
  if (!scope?.length || scope.some(protectedPath)) throw new Error('Provide authorized, unprotected --scope paths');
  root = realpathSync.native(root);
  const observed = inspectGuardScope(root, scope);
  if (observed.findings.length || observed.aliases.some(protectedPath)
      || observed.protectedPaths.some(relative => matchesPath(relative, observed.aliases))) {
    throw new Error('Hook scope could not be verified or overlaps protection');
  }
  const filename = hostFiles[host];
  const hostConfig = requireRecord(readJson(root, filename, { optional: true }) ?? {});
  const originalConfig = structuredClone(hostConfig);
  const events = host === 'cursor' ? cursorEvents : otherEvents;
  const hooks = requireRecord(hostConfig.hooks ?? {});
  if (host === 'cursor' && hostConfig.version !== undefined && hostConfig.version !== 1) {
    throw new Error('Unsupported Cursor Hook config version');
  }
  for (const [index, event] of events.entries()) {
    const command = hookCommand(host, ['pre', 'post', 'stop'][index], root, id, observed.head, orderedSet(scope));
    const handlers = hooks[event] ?? [];
    if (!Array.isArray(handlers)) throw new Error(`Invalid Hook handlers for ${event}`);
    const installed = handlers.flatMap(entry => entry?.hooks ?? [entry])
      .filter(entry => /guard-hook-launcher\.sh|guard-hooks\.mjs/.test(entry?.command ?? ''));
    if (installed.some(entry => entry.command !== command)) {
      throw new Error('A Repo Doctor Hook already locks a different task or scope in this host configuration');
    }
    if (!installed.length) {
      const matcher = index < 2 ? { matcher: matchers[host] } : {};
      hooks[event] = [...handlers, host === 'cursor' ? { ...matcher, command }
        : { ...matcher, hooks: [{ type: 'command', command, timeout: 60 }] }];
    }
  }

  const baseline = inspectGuardBaseline(root, id);
  if (baseline && !same(baseline.scope, orderedSet(scope))) throw new Error('The existing baseline locks a different scope');
  const state = { head: observed.head, scope: orderedSet(scope), verifyCommand: verifyCommand ?? null, shellPolicy: resolvedShellPolicy };
  if (baseline && runChangeGuard(root, 'check', { id }).findings.some(item => item.code === 'head_or_branch_changed')) {
    throw new Error('HEAD changed since the existing baseline');
  }
  const stateFile = configuredFile(id, host);
  const previous = readJson(root, stateFile, { optional: true });
  if (previous && !samePolicyState(previous, state)) throw new Error('The Hook policy for this task is already locked');
  const nextConfig = { ...hostConfig, ...(host === 'cursor' ? { version: 1 } : {}), hooks };
  if (baseline && !same(nextConfig, originalConfig)) {
    throw new Error('Install Hooks before capturing the baseline, or use workflow isolate --host');
  }
  assertPrivateGuardState(root);
  ensureDirectory(root, '.repo-doctor');
  ensurePrivateIgnore(root);
  ensureDirectory(root, hookRoot);
  return withLock(root, `${hookRoot}/install-${host}.lock`, () => {
    const existing = readJson(root, filename, { optional: true });
    if (!same(existing ?? {}, originalConfig) || !same(readJson(root, stateFile, { optional: true }), previous)) {
      throw new Error('Hook configuration changed during installation. Inspect it before retrying');
    }
    if (!same(nextConfig, originalConfig)) {
      ensureDirectory(root, path.posix.dirname(filename));
      writeJson(root, filename, nextConfig);
    }
    const started = baseline ? runChangeGuard(root, 'status', { id }) : runChangeGuard(root, 'begin', { id, scope });
    if (!['baseline_available', 'baseline_created'].includes(started.status) || started.findings.length) {
      throw new Error('Could not establish the Hook baseline');
    }
    if (!previous) writeJson(root, stateFile, state);
    return { status: 'installed', host, config: filename, id, scope: state.scope, shellPolicy: state.shellPolicy, baseline: started };
  });
}

function structuredPaths(tool, input) {
  if (!input || typeof input !== 'object') return [];
  if (['apply_patch', 'ApplyPatch'].includes(tool)) {
    const patch = input.command ?? input.patch;
    if (typeof patch !== 'string' || !patch.startsWith('*** Begin Patch\n') || !patch.trimEnd().endsWith('*** End Patch')) return [];
    if (/^\*\*\* (?:Delete File:|Move to:)/m.test(patch)) return [];
    return [...patch.matchAll(/^\*\*\* (?:Add File:|Update File:) (.+)$/gm)].map(match => match[1]);
  }
  const filename = input.file_path ?? input.path ?? input.notebook_path;
  return typeof filename === 'string' ? [filename] : [];
}

function hookPath(root, cwd, filename) {
  if (typeof filename !== 'string' || !filename || /[\u0000-\u001f\u007f]/.test(filename)
      || filename.split(/[\\/]/).some(part => part === '..')) throw new Error('Unverifiable write path');
  const absolute = path.resolve(cwd, filename);
  const relative = path.relative(root, absolute).split(path.sep).join('/');
  const checked = safePath(root, relative);
  try {
    const stat = lstatSync(checked);
    if (!stat.isFile() || stat.nlink !== 1) throw new Error('Expected an unshared regular file');
    return path.relative(root, realpathSync.native(checked)).split(path.sep).join('/');
  } catch (error) {
    if (error.code === 'ENOENT') return relative;
    throw error;
  }
}

function blockedFinding(report) {
  return report.findings.some(item => item.level === 'violation'
    || item.level === 'unknown' && item.code !== 'configured_git_filters_disabled'
    || item.code === 'preexisting_change_touched'
    || item.code === 'dependency_changed'
    || item.code === 'sensitive_configuration_changed');
}

function displayEvent(host, stage, decision, message) {
  if (stage === 'pre' && decision === 'deny') {
    if (host === 'cursor') return { permission: 'deny', user_message: message, agent_message: message };
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: message } };
  }
  if (stage === 'pre' && host === 'cursor') return { permission: 'allow' };
  if (stage === 'post' && message) return host === 'cursor' ? { additional_context: message }
    : { hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: message } };
  if (stage === 'stop' && message && host !== 'cursor') return { systemMessage: message };
  return {};
}

function observeReceipt(root, id, markdown) {
  const digest = createHash('sha256').update(markdown).digest('hex').slice(0, 16);
  const filename = `${hookRoot}/${id}-${digest}.md`;
  try { writeFileSync(safePath(root, filename), markdown, { flag: 'wx', mode: 0o600 }); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (!lstatSync(safePath(root, filename)).isFile()) throw new Error('Invalid receipt destination');
  }
  return filename;
}

export async function handleGuardHook(host, stage, root, id, scope, event) {
  const deny = message => displayEvent(host, stage, 'deny', 'Repo Doctor: ' + message);
  try {
    // Hooks are installed in Git worktrees, but hosts may invoke a copied config
    // from an ordinary folder. Do not slow or block normal editing there.
    if (!existsSync(path.join(root, '.git'))) return {};
    validateChangeGuardId(id);
    const state = readJson(root, configuredFile(id, host), { optional: true });
    if (!state) return {};
    // Cursor Stop supplies workspace roots without the tool events' cwd.
    const location = event.cwd ?? (host === 'cursor' && event.workspace_roots?.length === 1 ? event.workspace_roots[0] : null);
    const cwd = realpathSync.native(location);
    const subdir = path.relative(root, cwd);
    if (subdir === '..' || subdir.startsWith('..' + path.sep) || path.isAbsolute(subdir)) return deny('hook worktree binding does not match.');
    const baseline = inspectGuardBaseline(root, id);
    if (!baseline) return {};
    if (!same(baseline.scope, orderedSet(scope)) || !same(state.scope, baseline.scope)) {
      return deny('scope or baseline is unavailable.');
    }
    const report = runChangeGuard(root, 'check', { id });
    const unsafe = blockedFinding(report);
    if (stage === 'post') {
      if (unsafe) return deny(`Change Guard ${report.status}. Stop and inspect the scope before continuing.`);
      try {
        const tool = event.tool_name;
        if (structuredTools.has(tool)) {
          const toolCwd = realpathSync.native(path.resolve(cwd, event.tool_input?.workdir ?? event.tool_input?.working_directory ?? '.'));
          const editedPaths = structuredPaths(tool, event.tool_input).map(file => hookPath(root, toolCwd, file));
          if (editedPaths.length) {
            const scarReport = matchRepoScars(root, editedPaths);
            if (scarReport.matches.length) {
              return displayEvent(host, stage, 'report', formatScarContextAlert(scarReport.matches));
            }
          }
        }
      } catch {
        /* Advisory scar lookup never blocks an allowed post-tool check. */
      }
      return {};
    }
    if (stage === 'stop') {
      const receipt = renderVerificationReceipt(await buildVerificationReceipt(root, id), 'markdown');
      const heading = '\n## Local verification command\n\n';
      const shellPolicy = normalizeShellPolicy(state.shellPolicy);
      let evidence;
      try {
        const observed = readWorkflowVerification(root, id);
        evidence = observed ? `- Status: ${observed.status}\n- Exit code: ${observed.exitCode ?? 'unknown'}\n- Command digest: ${observed.commandDigest}\n`
          : '- Status: no execution recorded\n';
      } catch {
        evidence = '- Status: unverified observation\n';
      }
      evidence += `- Shell policy: ${shellPolicy}\n`;
      const filename = observeReceipt(root, id, receipt + heading + evidence);
      return displayEvent(host, stage, 'report', `Repo Doctor Change Guard ${report.status}. PR receipt saved to ${filename}.`);
    }
    if (unsafe) return deny('the current Change Guard comparison requires review.');
    const tool = event.tool_name;
    if (shellTools.has(tool)) {
      const input = event.tool_input;
      const shellPolicy = normalizeShellPolicy(state.shellPolicy);
      const toolCwd = realpathSync.native(path.resolve(cwd, input?.workdir ?? input?.working_directory ?? '.'));
      const toolRel = path.relative(root, toolCwd);
      const insideWorktree = toolRel !== '..' && !toolRel.startsWith('..' + path.sep) && !path.isAbsolute(toolRel);
      if (input?.command === state.verifyCommand && state.verifyCommand && toolCwd === root) {
        return displayEvent(host, stage, 'allow');
      }
      if (shellPolicy === 'advisory' && insideWorktree) {
        return displayEvent(host, stage, 'allow');
      }
      if (shellPolicy === 'verify-and-readonly' && insideWorktree && isSafeReadOnlyShellCommand(input?.command, root, toolCwd)) {
        return displayEvent(host, stage, 'allow');
      }
      if (shellPolicy === 'verify-and-readonly') {
        return deny('terminal command is not in the read-only allowlist or configured --verify-command.');
      }
      return deny('terminal effects are opaque. Only the preflighted verification command is permitted here.');
    }
    if (!structuredTools.has(tool) || tool === 'Delete') return deny('unrecognized or destructive write tool.');
    const toolCwd = realpathSync.native(path.resolve(cwd, event.tool_input?.workdir ?? event.tool_input?.working_directory ?? '.'));
    const paths = structuredPaths(tool, event.tool_input).map(file => hookPath(root, toolCwd, file));
    if (!paths.length) return deny('write targets could not be resolved.');
    const observed = inspectGuardScope(root, paths);
    if (observed.findings.length) return deny('write target coverage is unavailable.');
    for (const relative of observed.aliases) {
      if (!withinScope(relative, baseline.aliases)) return deny('violation: write is outside the declared scope.');
      if (protectedPath(relative) || matchesPath(relative, baseline.protectedPaths)
          || matchesPath(relative, observed.protectedPaths)) return deny('violation: write targets a protected path.');
      if (matchesPath(relative, baseline.dirtyPaths)) return deny('violation: write targets preexisting user work.');
    }
    return displayEvent(host, stage, 'allow');
  } catch {
    return deny('could not read the Hook policy or compare the worktree.');
  }
}

export function runGuardHooksCli(args, cwd = process.cwd()) {
  const [action, ...rest] = args;
  if (action === 'install') {
    const options = parseOptions(rest, { values: ['--host', '--id', '--root', '--verify-command', '--shell-policy'], repeat: ['--scope'] });
    return installGuardHooks(path.resolve(cwd, options['--root'] ?? '.'), {
      host: required(options, '--host'), id: required(options, '--id'), scope: options['--scope'],
      verifyCommand: options['--verify-command'],
      shellPolicy: options['--shell-policy'],
    });
  }
  if (action === 'update') {
    const options = parseOptions(rest, {
      values: ['--host', '--id', '--root', '--verify-command', '--shell-policy'],
      repeat: ['--scope'],
      flags: ['--clear-verify-command'],
    });
    return updateGuardHooks(path.resolve(cwd, options['--root'] ?? '.'), {
      host: required(options, '--host'),
      id: required(options, '--id'),
      scope: options['--scope'],
      verifyCommand: options['--verify-command'],
      clearVerifyCommand: options['--clear-verify-command'] === true,
      shellPolicy: options['--shell-policy'],
    });
  }
  if (action === 'uninstall') {
    const options = parseOptions(rest, { values: ['--host', '--id', '--root'] });
    return uninstallGuardHooks(path.resolve(cwd, options['--root'] ?? '.'), {
      host: required(options, '--host'),
      id: options['--id'] ?? null,
    });
  }
  throw new Error('Usage: repo-doctor-skills hooks (install|update|uninstall) --host codex|claude|cursor [--id ID] [--scope PATH ...] [--root PATH]');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [host, stage, root, id, ...scope] = process.argv.slice(2);
  try {
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk;
      if (Buffer.byteLength(input) > maxStateBytes) throw new Error('Hook payload exceeds the input limit');
    }
    console.log(JSON.stringify(await handleGuardHook(host, stage, root, id, scope, JSON.parse(input))));
  } catch {
    console.log(JSON.stringify(displayEvent(host, stage, 'deny', 'Repo Doctor: the Hook payload could not be verified.')));
  }
}
