import path from "node:path";
import { homedir } from "node:os";
import { parseOptions, required } from "./state-cli-options.mjs";
import { readJson } from "./local-state-files.mjs";
import { targetFromAgent } from "./install.mjs";

export const workspaceUsage = [
  "  repo-doctor-skills init [--root PATH] [--host auto|claude|cursor|codex] [--shared-scars] [--subagents] [--apply] [--json]",
  "  repo-doctor-skills scars add --id ID --glob GLOB --trap TEXT --invariant TEXT [--verify COMMAND] [--severity critical|high|medium] [--shared] [--replace] [--root PATH] [--json]",
  "  repo-doctor-skills scars match --path FILE [--path FILE ...] [--root PATH] [--json]",
  "  repo-doctor-skills scars list [--root PATH] [--json]",
  "  repo-doctor-skills scars remove --id ID [--root PATH] [--json]",
  "  repo-doctor-skills project conventions [--path FILE] [--root PATH] [--json]",
  "  repo-doctor-skills project init [--root PATH] [--apply] [--json]",
  "  repo-doctor-skills project check [--root PATH] [--json]",
  "  repo-doctor-skills project refresh --revision N [--root PATH] [--apply] [--json]",
  "  repo-doctor-skills task create --id ID --goal TEXT --acceptance TEXT [--acceptance TEXT ...] (--skill SLUG | --workflow ID) [--root PATH] [--json]",
  "  repo-doctor-skills task list [--root PATH] [--json]",
  "  repo-doctor-skills task save --id ID --input CONTEXT.json --revision N [--root PATH] [--json]",
  "  repo-doctor-skills task resume --id ID [--root PATH] [--json]",
  "  repo-doctor-skills change begin --id ID [--scope PATH ...] [--root PATH] [--json]",
  "  repo-doctor-skills change verify --id ID [--root PATH] [--json] -- EXECUTABLE [ARGS...]",
  "  repo-doctor-skills change check --id ID [--root PATH] [--json]",
  "  repo-doctor-skills change status --id ID [--root PATH] [--json]",
  "  repo-doctor-skills receipt export --id ID [--root PATH] [--format json|markdown | --json] [--out FILE]",
  "  repo-doctor-skills workflow isolate --id ID --scope PATH [--root PATH] [--snapshot-dirty] [--host codex|claude|cursor] [--verify-command COMMAND] [--shell-policy strict|verify-and-readonly|advisory] [--json]",
  "  repo-doctor-skills workflow verify --id ID [--root PATH] [--json] -- EXECUTABLE [ARG ...]",
  "  repo-doctor-skills workflow apply --id ID [--worktree PATH] [--root PATH] [--apply] [--allow-unverified] [--json]",
  "  repo-doctor-skills hooks install --host codex|claude|cursor --id ID --scope PATH [--root PATH] [--verify-command COMMAND] [--shell-policy strict|verify-and-readonly|advisory] [--json]",
  "  repo-doctor-skills hooks update --host codex|claude|cursor --id ID [--verify-command COMMAND | --clear-verify-command] [--shell-policy strict|verify-and-readonly|advisory] [--root PATH] [--json]",
  "  repo-doctor-skills hooks uninstall --host codex|claude|cursor [--id ID] [--root PATH] [--json]",
  "  repo-doctor-skills installations check [--target-dir PATH ...] [--json]",
].join("\n");

function formatInstallationsReport(report) {
  const lines = [`Repo Doctor installations check (${report.targets.length} target(s))`];
  let hasLegacy = false;
  let hasDrift = false;
  for (const target of report.targets) {
    if (target.ledger_status === "alias") {
      lines.push(`  ${target.path} [alias of ${target.alias_of}]`);
      continue;
    }
    const records = target.records ?? [];
    if (!records.length && !target.warnings.length && target.ledger_status === "absent") {
      lines.push(`  ${target.path}: empty / not installed`);
      continue;
    }
    const current = records.filter(r => r.content_state === "current" && r.source_content_state !== "different" && !["renamed", "removed", "inactive"].includes(r.reason)).length;
    const outdated = records.filter(r => r.content_state === "current" && r.source_content_state === "different").length;
    const modified = records.filter(r => r.content_state === "modified").length;
    const missing = records.filter(r => r.content_state === "missing").length;
    const legacy = records.filter(r => ["renamed", "removed", "inactive"].includes(r.reason));
    const untracked = records.filter(r => r.origin === "unknown" && !["renamed", "removed"].includes(r.reason)).length;
    if (legacy.length) hasLegacy = true;
    if (outdated || modified || missing) hasDrift = true;
    const parts = [
      current ? `${current} up-to-date` : null,
      outdated ? `${outdated} outdated` : null,
      modified ? `${modified} modified` : null,
      missing ? `${missing} missing` : null,
      legacy.length ? `${legacy.length} legacy` : null,
      untracked ? `${untracked} untracked/third-party` : null,
    ].filter(Boolean);
    lines.push(`  ${target.path} [ledger: ${target.ledger_status}]: ${parts.length ? parts.join(", ") : "0 Skills"}`);
    for (const warning of target.warnings) lines.push(`    ! ${warning}`);
    for (const item of legacy) {
      const hint = item.replacement ? `renamed -> ${item.replacement}` : item.reason;
      lines.push(`    - ${item.slug} (${hint})`);
    }
    for (const item of records.filter(r => r.content_state === "modified" || r.content_state === "missing" || (r.content_state === "current" && r.source_content_state === "different"))) {
      const state = item.content_state === "current" ? "outdated vs current package" : item.content_state;
      lines.push(`    - ${item.slug} (${state})`);
    }
  }
  if (report.duplicates.length) {
    lines.push(`Duplicates across targets (${report.duplicates.length}):`);
    for (const dup of report.duplicates) {
      lines.push(`  - ${dup.slug} (${dup.content_state}): ${dup.installations.map(i => i.path).join(", ")}`);
    }
  }
  if (hasLegacy || hasDrift) {
    const pruneFlag = hasLegacy ? " --prune" : "";
    lines.push(`Tip: run "npx repo-doctor-skills install${pruneFlag}" to refresh unmodified managed Skills${hasLegacy ? " and prune unchanged managed legacy entries" : ""}. Unmanaged or modified Skills are protected.`);
  }
  lines.push("Use --json for the full structured report.");
  return lines.join("\n") + "\n";
}

function formatWorkspaceResult(group, action, result) {
  if (group === "installations") return formatInstallationsReport(result);
  const lines = [];
  if (group === "hooks") {
    if (action === "install") {
      lines.push(`Repo Doctor hooks installed (${result.host}): task ${result.id}`);
      lines.push(`  Config: ${result.config}`);
      lines.push(`  Scope: ${(result.scope ?? []).join(", ")}`);
      lines.push(`  Shell policy: ${result.shellPolicy}`);
    } else if (action === "update") {
      lines.push(`Repo Doctor hooks ${result.status} (${result.host}): task ${result.id}`);
      lines.push(`  Config: ${result.config}`);
      lines.push(`  Shell policy: ${result.shellPolicy}`);
      lines.push(`  Verify command: ${result.verifyCommand ?? "(none)"}`);
    } else if (result.status === "not_installed") {
      lines.push(`Repo Doctor hooks not installed for ${result.host} (${result.config}).`);
    } else {
      lines.push(`Repo Doctor hooks uninstalled (${result.host}): removed ${result.removedHandlers} handler(s)`);
      lines.push(`  Config: ${result.config}`);
      if (result.removedStateFiles?.length) lines.push(`  Removed state: ${result.removedStateFiles.join(", ")}`);
    }
  } else if (group === "workflow") {
    if (action === "isolate") {
      lines.push(`Repo Doctor isolated worktree ready: task ${result.id}`);
      lines.push(`  Worktree: ${result.worktree}`);
      lines.push(`  Scope: ${(result.scope ?? []).join(", ")}`);
      if (result.hookConfig) lines.push(`  Hooks: ${result.hookConfig} (shell policy: ${result.shellPolicy})`);
      if (result.snapshot?.paths?.length) lines.push(`  Snapshotted edits: ${result.snapshot.paths.join(", ")}`);
    } else if (action === "apply") {
      if (result.status === "applied") {
        lines.push(`Repo Doctor surgical patch applied to original worktree: task ${result.id}`);
        lines.push(`  Updated paths: ${result.changed_paths.join(", ")}`);
        lines.push(`  Verification: ${result.verification_status} (original Git index and unrelated dirty edits preserved)`);
      } else if (result.status === "conflict_saved_patch") {
        lines.push(`Repo Doctor detected overlapping dirty hunks for task ${result.id}; original files left untouched.`);
        lines.push(`  Saved clean patch: ${result.patch_file}`);
        lines.push(`  Paths in patch: ${result.changed_paths.join(", ")}`);
      } else if (result.status === "preview_clean") {
        lines.push(`Repo Doctor surgical apply preview (zero hunk overlap, ready to apply with --apply): task ${result.id}`);
        lines.push(`  Paths to update: ${result.changed_paths.join(", ")}`);
        lines.push(`  Verification: ${result.verification_status}`);
      } else if (result.status === "preview_conflict") {
        lines.push(`Repo Doctor surgical apply preview (overlapping dirty hunks detected; --apply will save a .patch file instead of overwriting): task ${result.id}`);
        lines.push(`  Conflicting candidate paths: ${result.changed_paths.join(", ")}`);
      } else {
        lines.push(`Repo Doctor workflow apply (${result.status}): no candidate changes to backport for task ${result.id}.`);
      }
    } else {
      lines.push(`Repo Doctor verification ${result.status} (exit code: ${result.exitCode === null ? "unavailable" : result.exitCode})`);
    }
  } else if (group === "project") {
    if (action === "conventions") {
      lines.push("Repo Doctor project conventions (observations only, no commands executed)");
      for (const key of ["manifest", "manager", "stack", "guidance", "layout", "validation_scripts"]) {
        const value = result[key];
        lines.push(`  ${key}: ${(Array.isArray(value) ? value.join(", ") : value) || "unknown"}`);
      }
      lines.push(`  Local samples: ${result.sample_count}`);
      for (const [key, value] of Object.entries(result.style)) lines.push(`  ${key}: ${value}`);
    } else if (action === "init") {
      if (result.existing) lines.push(`Repo Doctor project already initialized (revision ${result.project?.revision ?? "?"}).`);
      else if (!result.applied) lines.push("Repo Doctor project init preview (not applied). Re-run with --apply to save.");
      else lines.push(`Repo Doctor project initialized (revision ${result.project?.revision ?? 1}).`);
    } else if (action === "check") {
      lines.push(`Repo Doctor project check: ${result.status} (revision ${result.project?.revision ?? "?"})`);
      if (result.conventions_tracked === false) lines.push("  Older snapshot. Refresh to track formatting and lint configuration.");
      if (result.changed_paths?.length) lines.push(`  Changed paths: ${result.changed_paths.join(", ")}`);
      if (result.status === "STALE") lines.push(`Tip: run "repo-doctor-skills project refresh --revision ${result.project?.revision ?? 1} --apply" to refresh.`);
    } else {
      if (!result.applied) lines.push(`Repo Doctor project refresh preview (from revision ${result.expectedRevision ?? "?"}). Re-run with --apply to save.`);
      else lines.push(`Repo Doctor project refreshed (revision ${result.project?.revision ?? "?"}).`);
    }
  } else if (group === "task") {
    if (action === "create" || action === "save") {
      lines.push(`Repo Doctor task ${result.status.toLowerCase()}: ${result.id} (revision ${result.revision})`);
    } else if (action === "list") {
      if (!result.tasks?.length) lines.push("Repo Doctor tasks: 0 saved tasks.");
      else {
        lines.push(`Repo Doctor tasks (${result.tasks.length}):`);
        for (const task of result.tasks) {
          const target = [task.skill ? `skill: ${task.skill}` : null, task.workflow ? `workflow: ${task.workflow}` : null].filter(Boolean).join(", ");
          lines.push(`  - ${task.id} (rev ${task.revision}${target ? `, ${target}` : ""})`);
        }
      }
    } else {
      lines.push(`Repo Doctor task ${result.id} resumed: ${result.status} (revision ${result.revision})`);
      if (result.changed_paths?.length) lines.push(`  Changed paths: ${result.changed_paths.join(", ")}`);
      if (result.registry_changed) lines.push("  Note: workflow registry changed since checkpoint; manual reselection required.");
    }
  } else if (group === "init") {
    lines.push(result.applied
      ? `Repo Doctor initialized repository (${result.hosts.join(", ")})`
      : `Repo Doctor init preview (not applied; re-run with --apply to write): hosts [${result.hosts.join(", ")}]`);
    lines.push(`  Project profile: ${result.project.status} (rev ${result.project.revision})`);
    lines.push(`  Repo Scars: ${result.scars.status} (${result.scars.file}, ${result.scars.total_scars} scar(s)${result.scars.shared ? ", Git-shareable" : ""})`);
    for (const target of result.mcp) {
      lines.push(`  MCP (${target.host}): ${target.status}${target.file ? ` -> ${target.file}` : ""}`);
    }
    for (const agent of result.subagents ?? []) {
      lines.push(`  Subagent (${agent.host}): ${agent.status} -> ${agent.file}`);
    }
    for (const note of result.notes ?? []) lines.push(`  Tip: ${note}`);
  } else if (group === "scars") {
    if (action === "add") {
      lines.push(`Repo Doctor scar ${result.status}: ${result.scar.id} [${result.scar.severity}] (${result.scar.glob})`);
      lines.push(`  Trap: ${result.scar.trap}`);
      lines.push(`  Invariant: ${result.scar.invariant}`);
      if (result.scar.verify) lines.push(`  Verify hint: ${result.scar.verify}`);
    } else if (action === "remove") {
      lines.push(`Repo Doctor scar ${result.id}: ${result.status} (${result.total_scars} remaining)`);
    } else if (action === "list") {
      if (!result.scars.length) lines.push("Repo Doctor scars: 0 recorded scars.");
      else {
        lines.push(`Repo Doctor scars (${result.total_scars}):`);
        for (const scar of result.scars) {
          lines.push(`  - [${scar.severity}] ${scar.id} (${scar.glob}): ${scar.trap} -> ${scar.invariant}`);
        }
      }
    } else if (action === "match") {
      if (!result.matches.length) {
        lines.push(`Repo Doctor scars match: 0 matching scars for ${result.queried_paths.join(", ") || "(none)"}.`);
      } else {
        lines.push(`Repo Doctor scars matched (${result.matches.length} of ${result.total_scars}):`);
        for (const scar of result.matches) {
          lines.push(`  - [${scar.severity}] ${scar.id} (${scar.glob} -> ${scar.matched_paths.join(", ")}): ${scar.trap}`);
          lines.push(`    Invariant: ${scar.invariant}`);
          if (scar.verify) lines.push(`    Verify hint: ${scar.verify}`);
        }
      }
    }
  }
  lines.push("Use --json for the full structured report.");
  return lines.join("\n") + "\n";
}

export async function runWorkspaceCli(args, { stdout = process.stdout, stderr = process.stderr, cwd = process.cwd(), home = homedir(), env = process.env } = {}) {
  try {
    const [group, action, ...rest] = args;
    if (group === "change") {
      const { runChangeGuardCli } = await import("./change-guard-cli.mjs");
      return await runChangeGuardCli(args.slice(1), { stdout, stderr, cwd });
    }
    if (group === "receipt") {
      if (action !== "export") throw new Error("Unknown Receipt operation; see --help");
      const options = parseOptions(rest, { values: ["--root", "--id", "--format", "--out"] });
      const format = options["--format"] ?? (options["--json"] ? "json" : "markdown");
      if (!["json", "markdown"].includes(format) || (options["--json"] && format !== "json")) {
        throw new Error("Receipt format must be json or markdown; --json requires json");
      }
      const id = required(options, "--id");
      const { buildVerificationReceipt, renderVerificationReceipt, writeVerificationReceipt } = await import("./verification-receipt.mjs");
      const root = path.resolve(cwd, options["--root"] ?? ".");
      const output = renderVerificationReceipt(await buildVerificationReceipt(root, id), format);
      if (options["--out"]) writeVerificationReceipt(root, options["--out"], output);
      else stdout.write(output);
      return 0;
    }
    let result;
    if (group === "init") {
      const initTail = action ? [action, ...rest] : [];
      const options = parseOptions(initTail, { values: ["--root", "--host"], flags: ["--apply", "--shared-scars", "--subagents"] });
      const { initRepository } = await import("./repo-init.mjs");
      result = await initRepository(path.resolve(cwd, options["--root"] ?? "."), {
        host: options["--host"] ?? "auto",
        apply: options["--apply"] === true,
        sharedScars: options["--shared-scars"] === true,
        subagents: options["--subagents"] === true,
      });
    } else if (group === "scars") {
      const scarsMod = await import("./repo-scars.mjs");
      if (action === "add") {
        const options = parseOptions(rest, {
          values: ["--root", "--id", "--glob", "--trap", "--invariant", "--verify", "--severity"],
          flags: ["--shared", "--replace"],
        });
        result = scarsMod.addRepoScar(path.resolve(cwd, options["--root"] ?? "."), {
          id: required(options, "--id"),
          glob: required(options, "--glob"),
          trap: required(options, "--trap"),
          invariant: required(options, "--invariant"),
          verify: options["--verify"] ?? null,
          severity: options["--severity"] ?? "high",
          shared: options["--shared"] === true,
          replace: options["--replace"] === true,
        });
      } else if (action === "list") {
        const options = parseOptions(rest, { values: ["--root"] });
        result = scarsMod.listRepoScars(path.resolve(cwd, options["--root"] ?? "."));
      } else if (action === "match") {
        const options = parseOptions(rest, { values: ["--root"], repeat: ["--path"] });
        result = scarsMod.matchRepoScars(path.resolve(cwd, options["--root"] ?? "."), required(options, "--path"));
      } else if (action === "remove") {
        const options = parseOptions(rest, { values: ["--root", "--id"] });
        result = scarsMod.removeRepoScar(path.resolve(cwd, options["--root"] ?? "."), required(options, "--id"));
      } else {
        throw new Error("Unknown scars operation; choose add, list, match, or remove");
      }
    } else if (group === "hooks") {
      const { runGuardHooksCli } = await import("./guard-hooks.mjs");
      result = runGuardHooksCli(args.slice(1), cwd);
    } else if (group === "workflow") {
      const { runGuardedWorkflowCli } = await import("./guarded-workflow.mjs");
      result = await runGuardedWorkflowCli(args.slice(1), cwd);
    } else if (group === "project" && action === "conventions") {
      const options = parseOptions(rest, { values: ["--root", "--path"] });
      const { projectConventions } = await import("./project-conventions.mjs");
      result = projectConventions(path.resolve(cwd, options["--root"] ?? "."), options["--path"]);
    } else if (group === "project" && ["init", "check", "refresh"].includes(action)) {
      const options = parseOptions(rest, { values: action === "refresh" ? ["--root", "--revision"] : ["--root"], flags: action !== "check" ? ["--apply"] : [] });
      const root = path.resolve(cwd, options["--root"] ?? ".");
      const project = await import("./project-state.mjs");
      if (action === "init") result = await project.initProject(root, { apply: options["--apply"] === true });
      else if (action === "check") result = await project.checkProject(root);
      else {
        const revision = required(options, "--revision");
        if (!/^[1-9]\d*$/.test(revision) || !Number.isSafeInteger(Number(revision))) throw new Error("Revision must be a positive safe integer");
        result = await project.refreshProject(root, { apply: options["--apply"] === true, expectedRevision: Number(revision) });
      }
    } else if (group === "task") {
      const operations = {
        create: { values: ["--root", "--id", "--goal", "--skill", "--workflow"], repeat: ["--acceptance"] },
        list: { values: ["--root"] },
        save: { values: ["--root", "--id", "--input", "--revision"] },
        resume: { values: ["--root", "--id"] },
      };
      if (!operations[action]) throw new Error("Unknown task operation; see --help");
      const options = parseOptions(rest, operations[action]);
      const root = path.resolve(cwd, options["--root"] ?? ".");
      const project = await import("./project-state.mjs");
      if (action === "create") {
        result = await project.createProjectTask(root, {
          id: required(options, "--id"), goal: required(options, "--goal"),
          acceptance: required(options, "--acceptance"),
          skill: options["--skill"] ?? null, workflow: options["--workflow"] ?? null,
        });
      } else if (action === "list") result = await project.listProjectTasks(root);
      else if (action === "resume") result = await project.resumeProjectTask(root, { id: required(options, "--id") });
      else {
        const revision = required(options, "--revision");
        if (!/^(0|[1-9]\d*)$/.test(revision) || !Number.isSafeInteger(Number(revision))) throw new Error("Revision must be a nonnegative safe integer");
        const input = path.resolve(cwd, required(options, "--input"));
        const context = readJson(path.dirname(input), path.basename(input));
        result = await project.saveProjectTask(root, { id: required(options, "--id"), context, expectedRevision: Number(revision) });
      }
    } else if (group === "installations" && action === "check") {
      const options = parseOptions(rest, { repeat: ["--target-dir"] });
      const { inspectInstallations } = await import("./installation-state.mjs");
      const { bundledSkillsRoot, workspaceRuntime } = await import("./workspace-runtime.mjs");
      const runtime = await workspaceRuntime();
      const paths = options["--target-dir"] ?? [
        path.join(cwd, ".agents", "skills"), path.join(cwd, ".codex", "skills"), path.join(cwd, ".claude", "skills"),
        targetFromAgent("shared", env, home), targetFromAgent("codex", env, home), targetFromAgent("claude", env, home),
      ].filter(Boolean);
      const unique = [...new Set(paths.map(item => path.resolve(cwd, item)))];
      result = inspectInstallations({
        targets: unique.map((directory, index) => ({ label: `target-${index + 1}`, path: directory })),
        activeSlugs: [...runtime.inventory.keys()], sourceRoot: bundledSkillsRoot(),
      });
    } else throw new Error("Unknown command; see --help");
    const separator = args.indexOf("--");
    const flagSlice = separator < 0 ? args : args.slice(0, separator);
    const wantJson = flagSlice.includes("--json");
    stdout.write(wantJson ? JSON.stringify(result, null, 2) + "\n" : formatWorkspaceResult(group, action, result));
    if (group === "workflow" && action === "verify") return result.status === "passed" ? 0 : 1;
    if (group === "workflow" && action === "apply" && result.status === "conflict_saved_patch") return 1;
    return 0;
  } catch (error) {
    const message = args[0] === "receipt" && error.code
      ? (error.code === "EEXIST" ? "Receipt output file already exists" : "Unable to access the receipt root or output file")
      : error.message;
    stderr.write(`Repo Doctor state operation failed: ${message}\n`);
    return 1;
  }
}
