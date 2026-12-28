import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function parseArgs(argv) {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const options = {
    tag: `v${pkg.version}`,
    outDir: path.join(root, "dist", "release-assets"),
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--tag") {
      options.tag = argv[i + 1] ?? "";
      i += 1;
    } else if (argv[i] === "--out-dir") {
      options.outDir = path.resolve(root, argv[i + 1] ?? "");
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${argv[i]}`);
    }
  }
  if (!/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(options.tag)) {
    throw new Error(`Invalid --tag value: ${options.tag}`);
  }
  return options;
}

function main() {
  const { tag, outDir } = parseArgs(process.argv.slice(2));
  const version = tag.slice(1);
  const zipSourceDir = path.join(root, "dist", "chatgpt-skills");
  if (!existsSync(zipSourceDir)) {
    throw new Error("dist/chatgpt-skills is missing. Run `npm run build` first.");
  }
  const notesSource = path.join(root, "docs", `RELEASE_NOTES_${version}.md`);
  if (!existsSync(notesSource)) {
    throw new Error(`Release notes not found: docs/RELEASE_NOTES_${version}.md`);
  }

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const sourceZips = readdirSync(zipSourceDir)
    .filter((name) => name.endsWith(".zip"))
    .sort();
  if (sourceZips.length === 0) {
    throw new Error("No Skill ZIPs found under dist/chatgpt-skills.");
  }

  const checksumLines = [];
  for (const zipName of sourceZips) {
    const base = zipName.replace(/\.zip$/, "");
    const versionedName = `${base}-${tag}.zip`;
    const dst = path.join(outDir, versionedName);
    copyFileSync(path.join(zipSourceDir, zipName), dst);
    checksumLines.push(`${sha256File(dst)}  ${versionedName}`);
  }

  const checksumName = `SHA256SUMS-${tag}.txt`;
  const manifestName = `Repo-Doctor-Skills-${tag}-RELEASE_MANIFEST.txt`;
  const notesName = `Repo-Doctor-Skills-${tag}-RELEASE_NOTES.md`;

  writeFileSync(path.join(outDir, checksumName), `${checksumLines.join("\n")}\n`, "utf8");
  writeFileSync(
    path.join(outDir, manifestName),
    `Version: ${version}\nTag: ${tag}\n\nAssets:\n${checksumLines.map((line) => `  ${line}`).join("\n")}\n`,
    "utf8",
  );
  copyFileSync(notesSource, path.join(outDir, notesName));

  console.log(`Prepared ${sourceZips.length + 3} release assets for ${tag} in ${path.relative(root, outDir)}`);
}

main();
