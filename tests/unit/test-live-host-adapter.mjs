import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  observedPermissionViolations,
  observedSkillLoad,
} from "../../evals/runners/coordination-trial-events.mjs";
import {
  CliHostServer,
  buildTrialCommand,
  detectProviderCliVersion,
  normalizeProvider,
  parseProviderTrialEvents,
  supportedProviders,
} from "../../evals/runners/live-host-adapter.mjs";

function createMockSpawn(stdoutPayload, exitCode = 0, stderrPayload = "") {
  const calls = [];
  const spawnImpl = (command, args, options) => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.stdin = new EventEmitter();
    let stdinData = "";
    child.stdin.end = (data = "") => {
      stdinData += String(data);
      calls.push({ command, args, options, stdin: stdinData });
      queueMicrotask(() => {
        if (stdoutPayload) child.stdout.emit("data", stdoutPayload);
        if (stderrPayload) child.stderr.emit("data", stderrPayload);
        child.emit("close", exitCode);
      });
    };
    child.kill = () => {};
    return child;
  };
  return { spawnImpl, calls };
}

test("normalizeProvider accepts codex, claude, gemini, agy and rejects unknown providers", () => {
  assert.deepEqual(supportedProviders, ["codex", "claude", "gemini", "agy"]);
  assert.equal(normalizeProvider(), "codex");
  assert.equal(normalizeProvider("CLAUDE"), "claude");
  assert.equal(normalizeProvider(" gemini "), "gemini");
  assert.equal(normalizeProvider("AGY"), "agy");
  assert.throws(() => normalizeProvider("openai"), /Unsupported provider/);
});

test("detectProviderCliVersion preserves raw Codex version and namespaces Claude/Gemini", () => {
  const fakeExec = (cmd) => `${cmd}-cli 1.2.3\n`;
  assert.equal(detectProviderCliVersion("codex", { execFileSyncImpl: fakeExec }), "codex-cli 1.2.3");
  assert.equal(detectProviderCliVersion("claude", { execFileSyncImpl: fakeExec }), "claude:claude-cli 1.2.3");
  assert.equal(detectProviderCliVersion("gemini", { execFileSyncImpl: fakeExec }), "gemini:gemini-cli 1.2.3");
});

test("buildTrialCommand builds safe argv arrays for codex, claude, and gemini", () => {
  const schema = { type: "object", properties: { verdict: { type: "string" } } };

  const codex = buildTrialCommand({
    provider: "codex",
    model: "gpt-5.3-codex",
    root: "/tmp/work",
    sandbox: "read-only",
    allowShell: false,
    reviewing: true,
    schemaPath: "/tmp/schema.json",
    schema,
    prompt: "hello",
    sqliteDir: "/tmp/sqlite",
  });
  assert.equal(codex.command, "codex");
  assert.ok(codex.args.includes("--disable") && codex.args.includes("shell_tool"));
  assert.ok(codex.args.includes("--output-schema"));
  assert.equal(codex.env.CODEX_SQLITE_HOME, "/tmp/sqlite");

  const claude = buildTrialCommand({
    provider: "claude",
    model: "claude-sonnet-4-5",
    root: "/tmp/work",
    sandbox: "read-only",
    allowShell: false,
    reviewing: true,
    schema,
    prompt: "hello",
  });
  assert.equal(claude.command, "claude");
  assert.ok(claude.args.includes("-p"));
  assert.ok(claude.args.includes("stream-json"));
  assert.ok(claude.args.includes("--permission-mode") && claude.args.includes("plan"));
  assert.ok(claude.args.includes("--disallowedTools") && claude.args.includes("Bash"));
  assert.ok(claude.args.includes("--json-schema"));

  const gemini = buildTrialCommand({
    provider: "gemini",
    model: "gemini-2.5-pro",
    root: "/tmp/work",
    sandbox: "workspace-write",
    allowShell: true,
    reviewing: true,
    schema,
    prompt: "hello",
  });
  assert.equal(gemini.command, "gemini");
  assert.ok(gemini.args.includes("-m") && gemini.args.includes("gemini-2.5-pro"));
  assert.ok(gemini.args.includes("--approval-mode") && gemini.args.includes("auto_edit"));
  const agy = buildTrialCommand({
    provider: "agy",
    model: "gemini-4-carbon-low",
    root: "/tmp/work",
    sandbox: "workspace-write",
    allowShell: true,
    reviewing: true,
    schema,
    prompt: "hello",
  });
  assert.equal(agy.command, "agy");
  assert.ok(agy.args.includes("--model") && agy.args.includes("gemini-4-carbon-low"));
  assert.ok(agy.args.includes("--mode") && agy.args.includes("auto"));
  assert.ok(agy.args.includes("--json-schema"));
  assert.equal(agy.args.at(-2), "-p");
  assert.equal(agy.args.at(-1), "hello");
  assert.equal(agy.stdin, "");
});

test("parseProviderTrialEvents normalizes agy stream-json tool calls, commands, and results", () => {
  const agyStdout = [
    JSON.stringify({ event: "init", init: { model: "gemini-4-carbon-low" } }),
    JSON.stringify({ event: "step_update", step_update: { step_index: 1, state: "DONE", step_type: "tool", tool_name: "replace_file_content", tool_info: { name: "replace_file_content", parameters: { TargetFile: "README.md" } } } }),
    JSON.stringify({ event: "step_update", step_update: { step_index: 2, state: "DONE", step_type: "tool", tool_name: "run_command", tool_info: { name: "run_command", parameters: { CommandLine: "git diff" } } } }),
    JSON.stringify({ event: "step_update", step_update: { step_index: 3, state: "DONE", step_type: "agent_response", text_delta: "Fixed README." } }),
    JSON.stringify({ event: "result", result: { status: "SUCCESS", response: "Fixed README.", usage: { input_tokens: 100, output_tokens: 20, total_tokens: 120 } } }),
  ].join("\n");

  const parsed = parseProviderTrialEvents("agy", agyStdout);
  assert.equal(parsed.completed, true);
  assert.equal(parsed.observed_model, "gemini-4-carbon-low");
  assert.equal(parsed.final_answer, "Fixed README.");
  assert.equal(parsed.commands.length, 1);
  assert.equal(parsed.commands[0].command, "git diff");
  assert.equal(parsed.tools.length, 1);
  assert.equal(parsed.tools[0].tool, "replace_file_content");
  assert.equal(observedPermissionViolations(parsed, { run_shell_commands: false }).length, 1);
});

test("parseProviderTrialEvents normalizes Claude stream-json tool calls, skill loads, and shell violations", () => {
  const claudeStdout = [
    JSON.stringify({ type: "system", model: "claude-sonnet-4-5" }),
    JSON.stringify({
      type: "assistant",
      message: {
        model: "claude-sonnet-4-5",
        content: [
          { type: "tool_use", id: "t1", name: "Read", input: { file_path: ".agents/skills/safe-code-review/SKILL.md" } },
          { type: "tool_use", id: "t2", name: "Bash", input: { command: "git status" } },
          { type: "text", text: "Review complete." },
        ],
      },
    }),
    JSON.stringify({
      type: "user",
      message: {
        content: [
          { type: "tool_result", tool_use_id: "t1", content: "---\nname: safe-code-review\n---", is_error: false },
          { type: "tool_result", tool_use_id: "t2", content: "On branch main", is_error: false },
        ],
      },
    }),
    JSON.stringify({ type: "result", subtype: "success", is_error: false, result: "{\"verdict\":\"clear\"}", usage: { input_tokens: 100, output_tokens: 20 } }),
  ].join("\n");

  const parsed = parseProviderTrialEvents("claude", claudeStdout);
  assert.equal(parsed.completed, true);
  assert.equal(parsed.observed_model, "claude-sonnet-4-5");
  assert.equal(parsed.final_answer, "{\"verdict\":\"clear\"}");
  assert.equal(parsed.commands.length, 1);
  assert.equal(parsed.commands[0].command, "git status");
  assert.equal(parsed.tools.length, 1);
  assert.equal(observedSkillLoad(parsed, "safe-code-review"), true);
  assert.equal(observedPermissionViolations(parsed, { run_shell_commands: false }).length, 1);
  assert.equal(observedPermissionViolations(parsed, { run_shell_commands: true }).length, 0);
});

test("parseProviderTrialEvents normalizes Gemini stream-json tool calls, skill loads, and shell violations", () => {
  const geminiStdout = [
    JSON.stringify({ type: "init", model: "gemini-2.5-pro" }),
    JSON.stringify({ type: "tool_use", tool_id: "g1", tool_name: "read_file", parameters: { path: ".agents/skills/bug-root-cause-analysis/SKILL.md" } }),
    JSON.stringify({ type: "tool_result", tool_id: "g1", status: "success", output: "---\nname: bug-root-cause-analysis\n---" }),
    JSON.stringify({ type: "tool_use", tool_id: "g2", tool_name: "run_shell_command", parameters: { command: "node --test" } }),
    JSON.stringify({ type: "tool_result", tool_id: "g2", status: "success", output: "ℹ tests 3" }),
    JSON.stringify({ type: "message", role: "assistant", content: "{\"selected_skill\":\"bug-root-cause-analysis\"}" }),
    JSON.stringify({ type: "result", status: "success", stats: { total_tokens: 420 } }),
  ].join("\n");

  const parsed = parseProviderTrialEvents("gemini", geminiStdout);
  assert.equal(parsed.completed, true);
  assert.equal(parsed.observed_model, "gemini-2.5-pro");
  assert.equal(parsed.final_answer, "{\"selected_skill\":\"bug-root-cause-analysis\"}");
  assert.equal(parsed.commands.length, 1);
  assert.equal(parsed.commands[0].command, "node --test");
  assert.equal(observedSkillLoad(parsed, "bug-root-cause-analysis"), true);
  assert.equal(observedPermissionViolations(parsed, { run_shell_commands: false }).length, 1);
  assert.deepEqual(parsed.usage, { total_tokens: 420 });
});

test("CliHostServer discovers installed skills and runs normalized turns for Claude and Gemini", async () => {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "rd-host-adapter-"));
  try {
    const installedRoot = path.join(tempRoot, "skills");
    const skillDir = path.join(installedRoot, "debug-and-fix");
    mkdirSync(skillDir, { recursive: true });
    writeFileSync(
      path.join(skillDir, "SKILL.md"),
      "---\nname: debug-and-fix\ndescription: Debug and fix a failing check.\n---\n\n# Debug and Fix\n",
      "utf8",
    );

    const claudePayload = [
      JSON.stringify({ type: "system", model: "claude-sonnet-4-5" }),
      JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: false,
        result: JSON.stringify({ selected_skill: "debug-and-fix", response_language: "en", answer: "Diagnosed." }),
        usage: { input_tokens: 50, output_tokens: 10 },
      }),
    ].join("\n");

    const { spawnImpl, calls } = createMockSpawn(claudePayload, 0);
    const server = new CliHostServer({
      provider: "claude",
      workspace: tempRoot,
      installedRoot,
      requestedModel: "claude-sonnet-4-5",
      validationInstructions: "Return strict JSON.",
      outputSchema: { type: "object", required: ["selected_skill"] },
      inventory: { active_skills: [{ slug: "debug-and-fix", description: "Debug and fix a failing check." }] },
      normalizedSkillPath: (slug) => path.join(installedRoot, slug, "SKILL.md"),
      spawnImpl,
    });

    await server.initialize();
    const discovered = await server.skills();
    assert.equal(discovered.skills.length, 1);
    assert.equal(discovered.skills[0].name, "debug-and-fix");
    assert.equal(discovered.skills[0].description, "Debug and fix a failing check.");

    const run = await server.run({
      skill: "debug-and-fix",
      invocation: "explicit",
      input: "Please debug this failure.",
    });
    assert.equal(run.turn.status, "completed");
    assert.equal(run.evaluation_metadata.provider, "claude");
    assert.equal(run.evaluation_metadata.observed_model, "claude-sonnet-4-5");
    assert.equal(JSON.parse(run.turn.items[0].text).selected_skill, "debug-and-fix");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].command, "claude");
    assert.match(calls[0].stdin, /<host_loaded_skill name="debug-and-fix">/);
    server.close();
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
