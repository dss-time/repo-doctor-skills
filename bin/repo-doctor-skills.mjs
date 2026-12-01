#!/usr/bin/env node

import { createRequire } from "node:module";
import { runInstallerCli } from "../scripts/install.mjs";
import { runWorkspaceCli, workspaceUsage } from "../scripts/workspace-cli.mjs";

const require = createRequire(import.meta.url);
const { version } = require("../package.json");
const args = process.argv.slice(2);

const separator = args.indexOf("--");
const cliArgs = separator < 0 ? args : args.slice(0, separator);

if (args.length === 0 || cliArgs.includes("--help")) {
  process.stdout.write([
    "Repo Doctor (repo-doctor-skills)",
    "",
    "Usage:",
    "  repo-doctor-skills install [options]",
    "  repo-doctor-skills skills lint [PATH ...] [--json]",
    workspaceUsage,
    "  repo-doctor-skills --help",
    "  repo-doctor-skills --version",
    "",
    "Install options:",
    "  --preset recommended|full",
    "  --skill <slug>",
    "  --language en|zh-CN",
    "  --agent codex|shared",
    "  --target-dir <path>",
    "  --force (compatibility option)",
    "",
    "English is the default. Chinese requests use the same English Skills with Chinese activation metadata. Installation is offline. Reinstalling replaces selected same-name Skills, including local edits. Identical content is skipped.",
    "Change Guard reports only. --scope accepts slash-separated repository-relative files or directories.",
    "Change Guard findings and unknown coverage exit 0; command or state errors exit 1. Use --json for a compact report.",
    "Receipt export defaults to Markdown on stdout. --out creates a new repository-relative file.",
    "Skills lint defaults to the current directory. Exit codes: 0 clean or warnings only, 1 findings with errors, 2 command failure.",
    "",
  ].join("\n"));
  process.exitCode = 0;
} else if (cliArgs.includes("--version")) {
  process.stdout.write(`${version}\n`);
  process.exitCode = 0;
} else if (args[0] === "install") {
  process.exitCode = await runInstallerCli(args.slice(1));
} else if (args[0] === "skills") {
  const { runSkillLintCli } = await import("../scripts/skill-lint.mjs");
  process.exitCode = runSkillLintCli(args.slice(1));
} else if (["project", "task", "change", "receipt", "installations", "hooks", "workflow"].includes(args[0])) {
  process.exitCode = await runWorkspaceCli(args);
} else {
  process.stderr.write(`Unknown command ${JSON.stringify(args[0])}. Run repo-doctor-skills --help.\n`);
  process.exitCode = 2;
}
