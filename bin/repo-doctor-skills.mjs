#!/usr/bin/env node

import { createRequire } from "node:module";
import { runInstallerCli, runUninstallerCli } from "../src/install.mjs";
import { runWorkspaceCli, workspaceUsage } from "../src/workspace-cli.mjs";

const require = createRequire(import.meta.url);
const { version } = require("../package.json");
const args = process.argv.slice(2);

const separator = args.indexOf("--");
const cliArgs = separator < 0 ? args : args.slice(0, separator);

if (args.length === 0 || (cliArgs.includes("--help") && !["install", "uninstall"].includes(args[0]))) {
  process.stdout.write([
    "Repo Doctor (repo-doctor-skills)",
    "",
    "Usage:",
    "  repo-doctor-skills install [options]",
    "  repo-doctor-skills uninstall (--skill SLUG | --all) [--agent codex|claude|shared] [--target-dir PATH]",
    "  repo-doctor-skills skills lint [PATH ...] [--json] [--strict]",
    "  repo-doctor-skills skills audit [PATH ... | --installed] [--json] [--strict]",
    "  repo-doctor-skills mcp",
    workspaceUsage,
    "  repo-doctor-skills --help",
    "  repo-doctor-skills --version",
    "",
    "Install options:",
    "  --preset recommended|full",
    "  --skill <slug>",
    "  --language en|zh-CN (compatibility option; installed files are identical and always include Chinese triggers)",
    "  --agent codex|claude|shared",
    "  --target-dir <path>",
    "  --prune (remove retired or renamed legacy Repo Doctor Skills in the target)",
    "  --force (back up and replace modified managed Skills only)",
    "",
    "Default installation includes English rules with Chinese trigger summaries and reply-in-user-language instructions. --language zh-CN installs identical files offline and only switches CLI messages and installation metadata. Unmanaged conflicts stop installation. Modified Skills are protected by default. Prune and uninstall require an unchanged recorded installation.",
    "Change Guard reports only. --scope accepts slash-separated repository-relative files or directories.",
    "Change Guard findings and unknown coverage exit 0; command or state errors exit 1. Use --json for a compact report.",
    "Receipt export defaults to Markdown on stdout. --out creates a new repository-relative file.",
    "Skills lint defaults to the current directory. Exit codes: 0 clean or warnings only (unless --strict), 1 findings with errors (or warnings under --strict), 2 command failure.",
    "",
  ].join("\n"));
  process.exitCode = 0;
} else if (cliArgs.includes("--version")) {
  process.stdout.write(`${version}\n`);
  process.exitCode = 0;
} else if (args[0] === "install") {
  process.exitCode = await runInstallerCli(args.slice(1));
} else if (args[0] === "uninstall") {
  process.exitCode = await runUninstallerCli(args.slice(1));
} else if (args[0] === "skills") {
  const { runSkillLintCli } = await import("../src/skill-lint.mjs");
  process.exitCode = runSkillLintCli(args.slice(1));
} else if (args[0] === "mcp") {
  if (args.length > 1) {
    process.stderr.write("Usage: repo-doctor-skills mcp\n");
    process.exitCode = 2;
  } else {
    const { startMcpServer } = await import("../src/mcp-server.mjs");
    process.exitCode = await startMcpServer();
  }
} else if (["init", "scars", "project", "task", "change", "receipt", "installations", "hooks", "workflow"].includes(args[0])) {
  process.exitCode = await runWorkspaceCli(args);
} else {
  process.stderr.write(`Unknown command ${JSON.stringify(args[0])}. Run repo-doctor-skills --help.\n`);
  process.exitCode = 2;
}
