import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../../bin/repo-doctor-skills.mjs', import.meta.url));
const git = (root, ...args) => execFileSync('git', ['-C', root, '-c', 'core.hooksPath=.disabled-hooks', ...args], { encoding: 'utf8' });
const command = (root, ...args) => spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8', timeout: 20000 });

function fixture(t) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'repo-doctor-hook-test-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  git(root, 'init', '-q');
  mkdirSync(path.join(root, 'src'));
  for (const filename of ['src/allowed.txt', 'src/dirty.txt', 'README.md', 'src/package-lock.json']) {
    writeFileSync(path.join(root, filename), 'original\n');
  }
  git(root, 'add', '.');
  git(root, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'fixture');
  return root;
}

const hosts = {
  codex: ['.codex/hooks.json', ['PreToolUse', 'PostToolUse', 'Stop'], 'apply_patch'],
  claude: ['.claude/settings.local.json', ['PreToolUse', 'PostToolUse', 'Stop'], 'Edit'],
  cursor: ['.cursor/hooks.json', ['preToolUse', 'postToolUse', 'stop'], 'Write'],
};

for (const [host, [filename, events, tool]] of Object.entries(hosts)) {
  test(`${host} protocol preserves settings, gates writes, and emits a Stop receipt`, { skip: process.platform === 'win32' }, t => {
    const root = fixture(t);
    writeFileSync(path.join(root, 'src/dirty.txt'), 'user-owned change\n');
    const config = path.join(root, filename);
    mkdirSync(path.dirname(config));
    writeFileSync(config, '{"hooks":{},"fixture":true}\n');
    const args = ['hooks', 'install', '--host', host, '--id', 'fixture', '--scope', 'src'];
    const installed = command(root, ...args);
    assert.equal(installed.status, 0, installed.stderr);
    const before = readFileSync(config, 'utf8');
    const hookConfig = JSON.parse(before);
    assert.equal(hookConfig.fixture, true);
    assert.equal(command(root, ...args).status, 0);
    assert.equal(readFileSync(config, 'utf8'), before);
    const getHandler = index => {
      const entry = hookConfig.hooks[events[index]][0];
      return host === 'cursor' ? entry.command : entry.hooks[0].command;
    };
    const runHook = (index, payload, env) => {
      const result = spawnSync('bash', ['-c', (env ? `export PATH='${env.PATH}'; ` : '') + getHandler(index)], {
        cwd: root, input: JSON.stringify({ cwd: root, ...payload }), encoding: 'utf8', timeout: 20000, env,
      });
      assert.equal(result.status, 0, result.stderr);
      return result.stdout;
    };
    const edit = file => ({ tool_name: tool, tool_input: tool === 'apply_patch'
      ? { command: `*** Begin Patch\n*** Update File: ${file}\n@@\n-original\n+changed\n*** End Patch` }
      : { file_path: file } });
    assert.doesNotMatch(runHook(0, edit('src/allowed.txt')), /deny/);
    assert.match(runHook(0, edit('README.md')), /outside the declared scope/);
    assert.match(runHook(0, edit('src/package-lock.json')), /protected path/);
    assert.match(runHook(0, edit('src/.env')), /protected path/);
    assert.match(runHook(0, edit('src/dirty.txt')), /preexisting user work/);
    assert.match(runHook(0, { tool_name: host === 'cursor' ? 'Shell' : 'Bash', tool_input: { command: 'node -e 0' } }), /terminal effects are opaque/);
    writeFileSync(path.join(root, 'src/allowed.txt'), 'scoped fix\n');
    const verified = command(root, 'workflow', 'verify', '--id', 'fixture', '--json', '--', process.execPath, '-e', 'process.exit(0)');
    assert.equal(verified.status, 0, verified.stderr);
    assert.match(verified.stdout, /"status": "passed"/);
    runHook(2, host === 'cursor' ? { cwd: undefined, workspace_roots: [root] } : {});
    const receipts = readdirSync(path.join(root, '.repo-doctor/hooks')).filter(name => name.endsWith('.md'));
    assert.equal(receipts.length, 1);
    const receipt = readFileSync(path.join(root, '.repo-doctor/hooks', receipts[0]), 'utf8');
    assert.match(receipt, /Status: passed/);
    const failed = command(root, 'workflow', 'verify', '--id', 'fixture', '--json', '--', process.execPath, '-e', 'process.exit(3)');
    assert.equal(failed.status, 1);
    assert.match(failed.stdout, /"exitCode": 3/);
    writeFileSync(path.join(root, 'README.md'), 'rogue write\n');
    assert.match(runHook(1, edit('README.md')), /violation/);

    if (host === 'cursor') {
      const toolPath = path.join(root, '.repo-doctor/git-only-bin');
      mkdirSync(toolPath);
      for (const name of ['bash', 'git', 'mktemp', 'rm', 'rmdir']) {
        const program = execFileSync('bash', ['-c', `command -v ${name}`], { encoding: 'utf8' }).trim();
        symlinkSync(program, path.join(toolPath, name));
      }
      const env = { ...process.env, PATH: toolPath, BASH_ENV: "/dev/null" };
      assert.match(runHook(0, edit('src/allowed.txt'), env), /Node is unavailable.*cannot authorize writes/);
      assert.match(runHook(1, edit('README.md'), env), /Git-only check: violation/);
      runHook(2, {}, env);
      assert.match(readFileSync(path.join(root, '.repo-doctor/hooks/fixture-git-only-violation.md'), 'utf8'), /verification are unavailable/);
    }
  });
}

test('isolation checks dirty scope and keeps staged, unstaged and untracked work intact', t => {
  const root = fixture(t);
  const dirty = path.join(root, 'src/dirty.txt');
  writeFileSync(dirty, 'staged\n');
  git(root, 'add', 'src/dirty.txt');
  writeFileSync(dirty, 'unstaged\n');
  writeFileSync(path.join(root, 'draft.txt'), 'untracked\n');
  const before = git(root, 'status', '--porcelain=v1');
  const blocked = command(root, 'workflow', 'isolate', '--id', 'unsafe', '--scope', 'src');
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.stderr, /overlaps preexisting work/);
  const result = command(root, 'workflow', 'isolate', '--id', 'fixture', '--scope', 'src/allowed.txt', '--json');
  assert.equal(result.status, 0, result.stderr);
  const { worktree, baseline } = JSON.parse(result.stdout);
  t.after(() => rmSync(path.dirname(worktree), { recursive: true, force: true }));
  assert.equal(baseline.preexisting_paths, 0);
  assert.equal(readFileSync(path.join(worktree, 'src/dirty.txt'), 'utf8'), 'original\n');
  writeFileSync(path.join(worktree, 'src/allowed.txt'), 'candidate fix\n');
  const check = command(worktree, 'workflow', 'verify', '--id', 'fixture', '--', process.execPath, '-e',
    'require("node:assert/strict").equal(require("node:fs").readFileSync("src/allowed.txt", "utf8"), "candidate fix\\n")');
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /Repo Doctor verification passed \(exit code: 0\)/);
  assert.equal(readFileSync(path.join(root, 'src/allowed.txt'), 'utf8'), 'original\n');
  assert.equal(readFileSync(dirty, 'utf8'), 'unstaged\n');
  assert.equal(git(root, 'status', '--porcelain=v1'), before);
});

test('approved overlapping edits become the isolated patch baseline', t => {
  const root = fixture(t);
  const filename = 'src/dirty.txt';
  writeFileSync(path.join(root, filename), 'approved staged user text\n');
  git(root, 'add', filename);
  writeFileSync(path.join(root, filename), 'approved unstaged user text\nvalue=wrong\n');
  writeFileSync(path.join(root, 'unrelated.txt'), 'untracked user text\n');
  const before = git(root, 'status', '--porcelain=v1');
  const staged = git(root, 'show', ':' + filename);
  const initialHead = git(root, 'rev-parse', 'HEAD');
  const directoryScope = command(root, 'workflow', 'isolate', '--id', 'broad', '--scope', 'src', '--snapshot-dirty');
  assert.notEqual(directoryScope.status, 0);
  assert.match(directoryScope.stderr, /explicitly scoped/);
  const result = command(root, 'workflow', 'isolate', '--id', 'approved', '--scope', filename, '--snapshot-dirty', '--json');
  assert.equal(result.status, 0, result.stderr);
  const { worktree, baseline, snapshot } = JSON.parse(result.stdout);
  t.after(() => rmSync(path.dirname(worktree), { recursive: true, force: true }));
  assert.deepEqual(snapshot.paths, [filename]);
  assert.equal(baseline.preexisting_paths, 0);
  const candidate = path.join(worktree, filename);
  assert.equal(readFileSync(candidate, 'utf8'), 'approved unstaged user text\nvalue=wrong\n');
  writeFileSync(candidate, 'approved unstaged user text\nvalue=correct\n');
  const verify = command(worktree, 'workflow', 'verify', '--id', 'approved', '--', process.execPath, '-e',
    'require("node:assert/strict").equal(require("node:fs").readFileSync("src/dirty.txt", "utf8").split("\\n")[1], "value=correct")');
  assert.equal(verify.status, 0, verify.stderr);
  const patch = git(worktree, 'diff', 'HEAD', '--', filename);
  assert.match(patch, /^-value=wrong\n\+value=correct$/m);
  assert.doesNotMatch(patch, /^[+-]approved/m);
  assert.equal(readFileSync(path.join(root, filename), 'utf8'), 'approved unstaged user text\nvalue=wrong\n');
  assert.equal(git(root, 'show', ':' + filename), staged);
  assert.equal(git(root, 'rev-parse', 'HEAD'), initialHead);
  assert.equal(git(root, 'status', '--porcelain=v1'), before);
});

test('isolated worktree installs the host Hook before locking its baseline', { skip: process.platform === 'win32' }, t => {
  const root = fixture(t);
  const result = command(root, 'workflow', 'isolate', '--host', 'codex', '--id', 'hooked', '--scope', 'src/allowed.txt', '--json');
  assert.equal(result.status, 0, result.stderr);
  const { worktree, hookConfig } = JSON.parse(result.stdout);
  t.after(() => rmSync(path.dirname(worktree), { recursive: true, force: true }));
  const config = JSON.parse(readFileSync(path.join(worktree, hookConfig)));
  assert.ok(config.hooks.PreToolUse.length);
  const status = command(worktree, 'change', 'check', '--id', 'hooked', '--json');
  assert.equal(status.status, 0, status.stderr);
  assert.deepEqual(JSON.parse(status.stdout).changes, []);
});

test('unconfigured folders quietly skip and Windows commands use Node without Bash', async t => {
  const { handleGuardHook, hookCommand } = await import('../../src/guard-hooks.mjs');
  const plain = mkdtempSync(path.join(tmpdir(), 'plain-hook-'));
  t.after(() => rmSync(plain, { recursive: true, force: true }));
  assert.deepEqual(await handleGuardHook('codex', 'pre', plain, 'fixture', [], {}), {});
  const root = fixture(t);
  assert.deepEqual(await handleGuardHook('codex', 'pre', root, 'fixture', [], {}), {});
  const humanInstall = command(root, 'hooks', 'install', '--host', 'codex', '--id', 'fixture', '--scope', 'src/allowed.txt');
  assert.equal(humanInstall.status, 0);
  assert.match(humanInstall.stdout, /Repo Doctor hooks installed \(codex\): task fixture/);
  const policy = path.join(root, '.repo-doctor/hooks/fixture-codex.json');
  const originalPolicy = readFileSync(policy, 'utf8');
  writeFileSync(policy, '{broken');
  assert.match(JSON.stringify(await handleGuardHook('codex', 'pre', root, 'fixture', ['src/allowed.txt'], { cwd: root })), /deny/);
  writeFileSync(policy, originalPolicy);
  rmSync(path.join(root, '.repo-doctor/changes/fixture.json'));
  assert.deepEqual(await handleGuardHook('codex', 'pre', root, 'fixture', ['src/allowed.txt'], { cwd: root }), {});
  const windows = hookCommand('codex', 'pre', 'C:\\Project space', 'fixture', 'unused-head', ['src/file.txt'], 'win32');
  assert.match(windows, /guard-hooks\.mjs/);
  assert.doesNotMatch(windows, /bash|unused-head|\.cmd/);
  assert.match(windows, /"C:\\Project space"/);
  assert.throws(() => hookCommand('codex', 'pre', 'C:\\%unsafe%', 'fixture', '', ['src'], 'win32'));
});

test('hooks update modifies or clears verifyCommand without mutating baseline, and rejects scope changes', async t => {
  const { handleGuardHook } = await import('../../src/guard-hooks.mjs');
  const root = fixture(t);
  assert.equal(command(root, 'hooks', 'install', '--host', 'codex', '--id', 'upd', '--scope', 'src/allowed.txt').status, 0);
  const blocked = await handleGuardHook('codex', 'pre', root, 'upd', ['src/allowed.txt'], {
    cwd: root, tool_name: 'Bash', tool_input: { command: 'npm test' },
  });
  assert.match(JSON.stringify(blocked), /terminal effects are opaque/);

  const updated = command(root, 'hooks', 'update', '--host', 'codex', '--id', 'upd', '--verify-command', 'npm test', '--json');
  assert.equal(updated.status, 0, updated.stderr);
  assert.equal(JSON.parse(updated.stdout).status, 'updated');
  assert.equal(JSON.parse(updated.stdout).verifyCommand, 'npm test');

  const allowed = await handleGuardHook('codex', 'pre', root, 'upd', ['src/allowed.txt'], {
    cwd: root, tool_name: 'Bash', tool_input: { command: 'npm test' },
  });
  assert.doesNotMatch(JSON.stringify(allowed), /deny/);

  const scopeRejected = command(root, 'hooks', 'update', '--host', 'codex', '--id', 'upd', '--scope', 'README.md', '--verify-command', 'npm test');
  assert.equal(scopeRejected.status, 1);
  assert.match(scopeRejected.stderr, /Cannot change --scope/);

  const cleared = command(root, 'hooks', 'update', '--host', 'codex', '--id', 'upd', '--clear-verify-command', '--json');
  assert.equal(cleared.status, 0, cleared.stderr);
  assert.equal(JSON.parse(cleared.stdout).verifyCommand, null);

  const blockedAgain = await handleGuardHook('codex', 'pre', root, 'upd', ['src/allowed.txt'], {
    cwd: root, tool_name: 'Bash', tool_input: { command: 'npm test' },
  });
  assert.match(JSON.stringify(blockedAgain), /terminal effects are opaque/);
});

test('hooks uninstall removes Repo Doctor handlers and state across hosts while preserving user hooks and allowing reinstall', t => {
  for (const [host, [filename, events]] of Object.entries(hosts)) {
    const root = fixture(t);
    const config = path.join(root, filename);
    mkdirSync(path.dirname(config), { recursive: true });
    const customHook = host === 'cursor'
      ? { matcher: 'Write', command: 'echo user-hook' }
      : { matcher: 'Write', hooks: [{ type: 'command', command: 'echo user-hook', timeout: 30 }] };
    writeFileSync(config, JSON.stringify({
      ...(host === 'cursor' ? { version: 1 } : {}),
      fixture: true,
      hooks: { [events[0]]: [customHook] },
    }, null, 2) + '\n');

    const noop = command(root, 'hooks', 'uninstall', '--host', host, '--json');
    assert.equal(noop.status, 0, noop.stderr);
    assert.equal(JSON.parse(noop.stdout).status, 'not_installed');

    assert.equal(command(root, 'hooks', 'install', '--host', host, '--id', 'first-task', '--scope', 'src/allowed.txt').status, 0);
    const receiptPath = path.join(root, '.repo-doctor/hooks/first-task-receipt.md');
    writeFileSync(receiptPath, '# Preserved receipt\n');

    const wrongId = command(root, 'hooks', 'uninstall', '--host', host, '--id', 'other-task');
    assert.equal(wrongId.status, 1);
    assert.match(wrongId.stderr, /different task ID/);

    const uninstalled = command(root, 'hooks', 'uninstall', '--host', host, '--id', 'first-task', '--json');
    assert.equal(uninstalled.status, 0, uninstalled.stderr);
    const report = JSON.parse(uninstalled.stdout);
    assert.equal(report.status, 'uninstalled');
    assert.equal(report.removedHandlers, 3);
    assert.deepEqual(report.removedStateFiles, [`.repo-doctor/hooks/first-task-${host}.json`]);

    const remainingConfig = JSON.parse(readFileSync(config, 'utf8'));
    assert.equal(remainingConfig.fixture, true);
    assert.deepEqual(remainingConfig.hooks[events[0]], [customHook]);
    assert.equal(remainingConfig.hooks[events[1]], undefined);
    assert.equal(remainingConfig.hooks[events[2]], undefined);
    assert.equal(readFileSync(receiptPath, 'utf8'), '# Preserved receipt\n');

    const reinstalled = command(root, 'hooks', 'install', '--host', host, '--id', 'second-task', '--scope', 'README.md');
    assert.equal(reinstalled.status, 0, reinstalled.stderr);
  }
});

test('isSafeReadOnlyShellCommand allows benign inspection and blocks injection, write flags, and protected reads', async t => {
  const { isSafeReadOnlyShellCommand } = await import('../../src/guard-hooks.mjs');
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'rd-shell-policy-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'src'));
  writeFileSync(path.join(root, 'src/allowed.txt'), 'hello\n');
  writeFileSync(path.join(root, '.env'), 'SECRET=1\n');

  for (const allowed of [
    'git status --short',
    'git --no-pager diff src/allowed.txt',
    'git log -n 5 --oneline',
    'git show HEAD:src/allowed.txt',
    "rg 'foo|bar' src/allowed.txt",
    'rg --files src',
    'cat src/allowed.txt',
    'head -n 10 src/allowed.txt',
    'wc -l src/allowed.txt',
    'ls -la src',
    'pwd',
    'repo-doctor-skills change check --id fixture --json',
    'repo-doctor-skills skills lint skills',
  ]) {
    assert.equal(isSafeReadOnlyShellCommand(allowed, root, root), true, `expected allowed: ${allowed}`);
  }

  for (const blocked of [
    'git status && rm -rf src',
    'git diff > out.txt',
    'cat src/allowed.txt | sh',
    'ls; touch pwned',
    'ls $(whoami)',
    'ls "$(whoami)"',
    'ls `whoami`',
    'git -c core.pager=sh log',
    'git diff --output=out.txt',
    'git diff --ext-diff',
    'git checkout -- src/allowed.txt',
    'git commit -m nope',
    'rg --pre=sh pattern src',
    'rg --pre-glob=* pattern src',
    'tree -o out.txt',
    'cat .env',
    'cat .git/config',
    'cat ../outside.txt',
    'cat /etc/passwd',
    'rg secret .env',
    'node -e 0',
    'rm src/allowed.txt',
    'find . -exec sh {} ;',
    'repo-doctor-skills workflow verify --id fixture -- true',
    'cat "unclosed',
  ]) {
    assert.equal(isSafeReadOnlyShellCommand(blocked, root, root), false, `expected blocked: ${blocked}`);
  }
});

test('hooks --shell-policy tiers enforce strict, verify-and-readonly, and advisory and record policy in receipts', async t => {
  const { handleGuardHook } = await import('../../src/guard-hooks.mjs');
  const root = fixture(t);

  const badPolicy = command(root, 'hooks', 'install', '--host', 'codex', '--id', 'bad', '--scope', 'src/allowed.txt', '--shell-policy', 'permissive');
  assert.equal(badPolicy.status, 1);
  assert.match(badPolicy.stderr, /Unsupported --shell-policy/);

  const installed = command(root, 'hooks', 'install', '--host', 'codex', '--id', 'tiered', '--scope', 'src/allowed.txt',
    '--verify-command', 'npm test', '--shell-policy', 'verify-and-readonly', '--json');
  assert.equal(installed.status, 0, installed.stderr);
  assert.equal(JSON.parse(installed.stdout).shellPolicy, 'verify-and-readonly');

  const allowVerify = await handleGuardHook('codex', 'pre', root, 'tiered', ['src/allowed.txt'], {
    cwd: root, tool_name: 'Bash', tool_input: { command: 'npm test' },
  });
  assert.doesNotMatch(JSON.stringify(allowVerify), /deny/);

  const allowReadOnly = await handleGuardHook('codex', 'pre', root, 'tiered', ['src/allowed.txt'], {
    cwd: root, tool_name: 'Bash', tool_input: { command: "rg 'original' src/allowed.txt" },
  });
  assert.doesNotMatch(JSON.stringify(allowReadOnly), /deny/);

  const denyArbitrary = await handleGuardHook('codex', 'pre', root, 'tiered', ['src/allowed.txt'], {
    cwd: root, tool_name: 'Bash', tool_input: { command: 'node -e 0' },
  });
  assert.match(JSON.stringify(denyArbitrary), /read-only allowlist/);

  const denyChained = await handleGuardHook('codex', 'pre', root, 'tiered', ['src/allowed.txt'], {
    cwd: root, tool_name: 'Bash', tool_input: { command: 'git status && echo injected' },
  });
  assert.match(JSON.stringify(denyChained), /deny/);

  await handleGuardHook('codex', 'stop', root, 'tiered', ['src/allowed.txt'], { cwd: root });
  const receipts = readdirSync(path.join(root, '.repo-doctor/hooks')).filter(name => name.endsWith('.md'));
  assert.equal(receipts.length, 1);
  assert.match(readFileSync(path.join(root, '.repo-doctor/hooks', receipts[0]), 'utf8'), /Shell policy: verify-and-readonly/);

  const switched = command(root, 'hooks', 'update', '--host', 'codex', '--id', 'tiered', '--shell-policy', 'advisory', '--json');
  assert.equal(switched.status, 0, switched.stderr);
  assert.equal(JSON.parse(switched.stdout).shellPolicy, 'advisory');

  const allowAdvisoryShell = await handleGuardHook('codex', 'pre', root, 'tiered', ['src/allowed.txt'], {
    cwd: root, tool_name: 'Bash', tool_input: { command: 'node -e 0' },
  });
  assert.doesNotMatch(JSON.stringify(allowAdvisoryShell), /deny/);

  const denyOutsideWorkdir = await handleGuardHook('codex', 'pre', root, 'tiered', ['src/allowed.txt'], {
    cwd: root, tool_name: 'Bash', tool_input: { command: 'node -e 0', workdir: '..' },
  });
  assert.match(JSON.stringify(denyOutsideWorkdir), /deny/);

  const stillGatesWrites = await handleGuardHook('codex', 'pre', root, 'tiered', ['src/allowed.txt'], {
    cwd: root, tool_name: 'apply_patch',
    tool_input: { command: '*** Begin Patch\n*** Update File: README.md\n@@\n-original\n+changed\n*** End Patch' },
  });
  assert.match(JSON.stringify(stillGatesWrites), /outside the declared scope/);
});
