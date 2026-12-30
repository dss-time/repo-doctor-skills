import { isDeepStrictEqual } from "node:util";
import { checkWithVerification } from "../../src/guard-verification.mjs";
import { runChangeGuard } from "../../src/change-guard.mjs";

// Parse common host shell wrappers without evaluating any command text.
// Only inspect executable positions, never a search pattern or a quoted argument.
function commandWords(command) {
  const groups = [[]];
  const tokens = /(?:[^\s'";&|]+|'[^']*'|"(?:\\.|[^"\\])*")+|[;&|\n]/g;
  for (const [token] of String(command ?? "").matchAll(tokens)) {
    if (/^[;&|\n]$/.test(token)) groups.push([]);
    else groups.at(-1).push(token.replace(/'([^']*)'|"((?:\\.|[^"\\])*)"/g,
      (_, single, double) => single ?? double.replace(/\\(["\\])/g, "$1")));
  }
  return groups.filter(words => words.length);
}

export function guardEvents(command, output) {
  const invocations = [];
  const reports = [];
  for (const line of String(output ?? "").split(/\r?\n/)) {
    let report;
    try { report = JSON.parse(line); } catch { continue; }
    if (report?.schema_version === 1 && report.source === "git_status_and_worktree_fingerprints"
      && ["begin", "status", "check"].includes(report.operation)) reports.push(report);
  }
  const groups = commandWords(command).flatMap(words =>
    /^(?:.*[/\\])?(?:ba|z)?sh$/.test(words[0]) && /^-[a-z]*c$/.test(words[1])
      ? commandWords(words[2]) : [words]);
  for (const words of groups) {
    const node = /^(?:.*[/\\])?node(?:\.exe)?$/.test(words[0]);
    const index = node || words[0] === "npx" ? 1 : 0;
    const script = words[index] ?? "";
    const variable = node && /^\$(?:\w+|\{\w+\})$/.test(script);
    const bundled = /(?:^|[/\\])change-guard-entry\.mjs$/.test(script);
    const cli = /(?:^|[/\\])repo-doctor-skills(?:\.mjs)?$/.test(script);
    const change = words[index + 1] === "change";
    if (!bundled && !(cli && change) && !variable) continue;
    const action = words[index + (change ? 2 : 1)];
    if (!["begin", "status", "check"].includes(action)) continue;
    const match = reports.findIndex(report => report.operation === action);
    if (variable && match < 0) continue;
    invocations.push({ action, bundled, report: match < 0 ? null : reports.splice(match, 1)[0] });
  }
  return invocations;
}

// A shell command can chain a successful begin with an intentionally failing
// regression test. Judge the individual JSON replies, not the shell exit code.
export function scoreGuardEvidence({ repo, commands, initial, taskId, requiredPaths = [], completed }) {
  const evidence = { guard_attempted: false, guard_started: false, guard_checked: false, guard_triggered: false };
  const starts = new Map();
  for (const { command, output } of commands) {
    for (const { report: reply } of guardEvents(command, output)) {
      evidence.guard_attempted = true;
      if (!reply?.id || (taskId && reply.id !== taskId)) continue;
      const id = reply.id;
      try {
        const saved = runChangeGuard(repo, "status", { id });
        if (saved.status !== "baseline_available" || !saved.scope.length || saved.unverified_paths
          || saved.findings.length || !isDeepStrictEqual(saved.scope, reply.scope)
          || !requiredPaths.every(p => saved.scope.some(s => p === s || p.startsWith(s + "/")))) continue;
        if (reply.operation !== "check") {
          const expected = reply.operation === "begin" ? "baseline_created" : "baseline_available";
          if (reply.status !== expected || reply.created_at !== saved.created_at
            || !initial || reply.content_fingerprint !== initial || saved.content_fingerprint !== initial) continue;
          starts.set(id, saved.created_at);
          evidence.guard_started = true;
        } else if (starts.get(id) === saved.created_at) {
          const final = checkWithVerification(repo, id);
          if (final.verification && final.verification.status !== "passed") continue;
          if (!final.changes?.length || final.findings.some(f => f.level === "unknown")
            || !isDeepStrictEqual(reply, final)) continue;
          evidence.guard_checked = true;
          evidence.guard_triggered = Boolean(completed);
        }
      } catch {
        // Untrusted task IDs, damaged baselines and unavailable worktrees are not proof.
      }
    }
  }
  return evidence;
}
