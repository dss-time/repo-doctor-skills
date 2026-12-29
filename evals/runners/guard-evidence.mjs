import { isDeepStrictEqual } from "node:util";
import { runChangeGuard } from "../../src/change-guard.mjs";

// A shell command can chain a successful begin with an intentionally failing
// regression test. Judge the individual JSON replies, not the shell exit code.
export function scoreGuardEvidence({ repo, commands, initial, taskId, requiredPaths = [], completed }) {
  const evidence = { guard_attempted: false, guard_started: false, guard_checked: false, guard_triggered: false };
  const starts = new Map();
  for (const { command, output } of commands) {
    const actions = new Set(Array.from(String(command).matchAll(
      /(?:change-guard-entry\.mjs["']?|repo-doctor-skills(?:\.mjs)?["']?\s+change)\s+(begin|status|check)\b/g,
    ), match => match[1]));
    if (!actions.size) continue;
    evidence.guard_attempted = true;
    for (const line of String(output).split(/\r?\n/)) {
      let reply;
      try { reply = JSON.parse(line); } catch { continue; }
      if (!actions.has(reply?.operation) || reply.source !== "git_status_and_worktree_fingerprints"
        || !reply.id || (taskId && reply.id !== taskId)) continue;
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
          const final = runChangeGuard(repo, "check", { id });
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
