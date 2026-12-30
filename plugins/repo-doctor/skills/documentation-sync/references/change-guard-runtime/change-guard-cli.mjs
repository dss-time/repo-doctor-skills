import path from "node:path";
import { parseOptions, required } from "./state-cli-options.mjs";

export async function runChangeGuardCli(args, { stdout = process.stdout, stderr = process.stderr, cwd = process.cwd() } = {}) {
  const [action, ...rest] = args;
  try {
    if (!["begin", "check", "status", "verify"].includes(action)) throw new Error("Unknown Change Guard operation; see --help");
    const separator = action === "verify" ? rest.indexOf("--") : -1;
    const options = parseOptions(separator < 0 ? rest : rest.slice(0, separator), { values: ["--root", "--id"], repeat: action === "begin" ? ["--scope"] : [] });
    const { runChangeGuard } = await import("./change-guard.mjs");
    const root = path.resolve(cwd, options["--root"] ?? ".");
    const id = required(options, "--id");
    let result;
    if (action === "verify" || action === "check") {
      const { checkWithVerification, verifyWorkflow } = await import("./guard-verification.mjs");
      result = action === "check" ? checkWithVerification(root, id) : {
        schema_version: 1, operation: action, id,
        ...verifyWorkflow(root, id, separator < 0 ? [] : rest.slice(separator + 1), { json: options["--json"] }),
      };
    } else result = runChangeGuard(root, action, { id, scope: options["--scope"] });
    if (options["--json"]) stdout.write(JSON.stringify(result) + "\n");
    else {
      const counts = result.changes === undefined ? "" : ` (${result.changes.length} changed paths)`;
      const findings = result.findings ?? [];
      const levels = ["violation", "warning", "unknown", "info"];
      const shown = levels.flatMap(level => findings.filter(item => item.level === level)).slice(0, 12);
      const baseline = result.preexisting_paths === undefined ? [] : [
        `Baseline: ${result.preexisting_paths} Git-visible dirty paths, ${result.scope.length} scope paths, HEAD ${result.head}`,
        ...(result.unverified_paths ? [`Dirty paths without fingerprints: ${result.unverified_paths}`] : []),
      ];
      stdout.write([
        `Change Guard ${action} ${result.id}: ${result.status}${counts}`,
        ...baseline,
        ...(result.verification ? [`Verification: ${result.verification.status} ${result.verification.staleReason ?? ""}`] : []),
        ...shown.map(item => `  ${item.level}: ${item.code}${item.path ? " " + JSON.stringify(item.path) : ""}${item.original_path ? " <- " + JSON.stringify(item.original_path) : ""}`),
        ...(findings.length > shown.length ? [`${findings.length - shown.length} more findings. Use --json for the full report.`] : []),
        ...(result.limitations ? [`Coverage limits: ${result.limitations.join(", ")}`] : []),
        ...(findings.some(item => item.level === "violation" || item.level === "warning") ? ["Review the affected paths and their diff before continuing. Change ownership is unknown."] : []),
      ].join("\n") + "\n");
    }
    const verification = action === "verify" ? result : result.verification;
    return verification && verification.status !== "passed" ? 1 : 0;
  } catch (error) {
    const message = error.code ? "Unable to access local Change Guard state or workspace" : error.message;
    if (args.includes("--json")) stderr.write(JSON.stringify({ schema_version: 1, status: "error", message }) + "\n");
    else stderr.write(`Change Guard failed: ${message}\n`);
    return 1;
  }
}
