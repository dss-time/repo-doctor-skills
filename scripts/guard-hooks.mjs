import { createHash } from 'node:crypto';
import { existsSync, lstatSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertPrivateGuardState, inspectGuardBaseline, inspectGuardScope, runChangeGuard, validateChangeGuardId } from './change-guard.mjs';
import { ensureDirectory, ensurePrivateIgnore, maxStateBytes, readJson, safePath, withLock, writeJson } from './local-state-files.mjs';
import { protectedPath, readWorkflowVerification, withinScope } from './guarded-workflow.mjs';
import { parseOptions, required } from './state-cli-options.mjs';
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

export function installGuardHooks(root, { host, id, scope, verifyCommand }) {
  if (!Object.hasOwn(hostFiles, host)) throw new Error('Choose a Hook host: codex, claude, or cursor');
  validateChangeGuardId(id);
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
  const state = { head: observed.head, scope: orderedSet(scope), verifyCommand: verifyCommand ?? null };
  if (baseline && runChangeGuard(root, 'check', { id }).findings.some(item => item.code === 'head_or_branch_changed')) {
    throw new Error('HEAD changed since the existing baseline');
  }
  const stateFile = configuredFile(id, host);
  const previous = readJson(root, stateFile, { optional: true });
  if (previous && !same(previous, state)) throw new Error('The Hook policy for this task is already locked');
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
    return { status: 'installed', host, config: filename, id, scope: state.scope, baseline: started };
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
    if (stage === 'post') return unsafe ? deny(`Change Guard ${report.status}. Stop and inspect the scope before continuing.`) : {};
    if (stage === 'stop') {
      const receipt = renderVerificationReceipt(await buildVerificationReceipt(root, id), 'markdown');
      const heading = '\n## Local verification command\n\n';
      let evidence;
      try {
        const observed = readWorkflowVerification(root, id);
        evidence = observed ? `- Status: ${observed.status}\n- Exit code: ${observed.exitCode ?? 'unknown'}\n- Command digest: ${observed.commandDigest}\n`
          : '- Status: no execution recorded\n';
      } catch {
        evidence = '- Status: unverified observation\n';
      }
      const filename = observeReceipt(root, id, receipt + heading + evidence);
      return displayEvent(host, stage, 'report', `Repo Doctor Change Guard ${report.status}. PR receipt saved to ${filename}.`);
    }
    if (unsafe) return deny('the current Change Guard comparison requires review.');
    const tool = event.tool_name;
    if (shellTools.has(tool)) {
      const input = event.tool_input;
      if (input?.command === state.verifyCommand && state.verifyCommand
          && realpathSync.native(path.resolve(cwd, input.workdir ?? input.working_directory ?? '.')) === root) {
        return displayEvent(host, stage, 'allow');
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
  if (action !== 'install') throw new Error('Usage: repo-doctor-skills hooks install --host codex|claude|cursor --id ID --scope PATH [--root PATH]');
  const options = parseOptions(rest, { values: ['--host', '--id', '--root', '--verify-command'], repeat: ['--scope'] });
  return installGuardHooks(path.resolve(cwd, options['--root'] ?? '.'), {
    host: required(options, '--host'), id: required(options, '--id'), scope: options['--scope'],
    verifyCommand: options['--verify-command'],
  });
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
