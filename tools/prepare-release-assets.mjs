import { createHash } from "node:crypto";
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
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
      const value = argv[i + 1];
      if (!value?.trim() || value.startsWith("-")) throw new Error("--out-dir requires a directory path");
      options.outDir = path.resolve(root, value);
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

  const sourceZips = readdirSync(zipSourceDir)
    .filter((name) => name.endsWith(".zip"))
    .sort();
  if (sourceZips.length === 0) {
    throw new Error("No Skill ZIPs found under dist/chatgpt-skills.");
  }

  // Never delete caller-provided paths. Publish only into an empty directory
  // and use exclusive creation even if another process races the check.
  mkdirSync(outDir, { recursive: true });
  if (!lstatSync(outDir).isDirectory() || readdirSync(outDir).length !== 0) {
    throw new Error("Choose a new or empty output directory with --out-dir");
  }
  const checksumLines = [];
  for (const zipName of sourceZips) {
    const base = zipName.replace(/\.zip$/, "");
    const versionedName = `${base}-${tag}.zip`;
    const dst = path.join(outDir, versionedName);
    copyFileSync(path.join(zipSourceDir, zipName), dst, constants.COPYFILE_EXCL);
    checksumLines.push(`${sha256File(dst)}  ${versionedName}`);
  }

  const checksumName = `SHA256SUMS-${tag}.txt`;
  const manifestName = `Repo-Doctor-Skills-${tag}-RELEASE_MANIFEST.txt`;
  const notesName = `Repo-Doctor-Skills-${tag}-RELEASE_NOTES.md`;

  writeFileSync(path.join(outDir, checksumName), `${checksumLines.join("\n")}\n`, { flag: "wx" });
  writeFileSync(
    path.join(outDir, manifestName),
    `Version: ${version}\nTag: ${tag}\n\nAssets:\n${checksumLines.map((line) => `  ${line}`).join("\n")}\n`,
    { flag: "wx" },
  );
  copyFileSync(notesSource, path.join(outDir, notesName), constants.COPYFILE_EXCL);

  console.log(`Prepared ${sourceZips.length + 3} release assets for ${tag} in ${path.relative(root, outDir)}`);
}

main();
