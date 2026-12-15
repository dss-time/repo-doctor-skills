import { appendFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const actionRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const binPath = path.join(actionRoot, "bin", "repo-doctor-skills.mjs");

function parseBoolean(value) {
  return String(value ?? "").trim().toLowerCase() === "true";
}

function writeOutput(name, value) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath || value === undefined || value === null) return;
  const delimiter = `RD_EOF_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  appendFileSync(outputPath, `${name}<<${delimiter}\n${value}\n${delimiter}\n`);
}

function buildCliArgs(env = process.env) {
  const mode = (env.INPUT_MODE || "skills-lint").trim();
  const root = (env.INPUT_ROOT || ".").trim();
  if (mode === "skills-lint" || mode === "skills-audit") {
    const rawPaths = (env.INPUT_PATHS || ".").trim();
    const paths = rawPaths.split(/\s+/).filter(Boolean);
    const args = ["skills", mode === "skills-audit" ? "audit" : "lint"];
    if (parseBoolean(env.INPUT_JSON)) args.push("--json");
    if (parseBoolean(env.INPUT_STRICT)) args.push("--strict");
    args.push("--", ...paths);
    return { mode, args };
  }
  const taskId = (env.INPUT_TASK_ID || "").trim();
  if (!taskId) throw new Error(`input task-id is required for mode ${JSON.stringify(mode)}`);
  if (mode === "change-check") {
    return { mode, args: ["change", "check", "--root", root, "--id", taskId, "--json"] };
  }
  if (mode === "receipt-export") {
    const format = (env.INPUT_FORMAT || "markdown").trim();
    const out = (env.INPUT_RECEIPT_OUT || "").trim();
    const args = ["receipt", "export", "--root", root, "--id", taskId, "--format", format];
    if (out) args.push("--out", out);
    return { mode, args };
  }
  throw new Error(`Unsupported mode ${JSON.stringify(mode)}. Choose skills-lint, skills-audit, change-check, or receipt-export.`);
}

export function runGitHubAction(env = process.env, cwd = process.cwd()) {
  const { mode, args } = buildCliArgs(env);
  const result = spawnSync(process.execPath, [binPath, ...args], {
    cwd,
    encoding: "utf8",
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (mode === "change-check" || ((mode === "skills-lint" || mode === "skills-audit") && parseBoolean(env.INPUT_JSON))) {
    writeOutput("report-json", (result.stdout || "").trim());
  }
  if (mode === "skills-audit" && !parseBoolean(env.INPUT_JSON) && process.env.GITHUB_STEP_SUMMARY && result.stdout) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Repo Doctor Skills Audit\n\n\`\`\`text\n${result.stdout.trim()}\n\`\`\`\n`);
  }
  if (mode === "receipt-export" && !(env.INPUT_RECEIPT_OUT || "").trim() && process.env.GITHUB_STEP_SUMMARY && result.stdout) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${result.stdout}\n`);
  }
  return result.status ?? 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = runGitHubAction();
  } catch (error) {
    process.stderr.write(`Repo Doctor Action failed: ${error.message}\n`);
    process.exitCode = 2;
  }
}
