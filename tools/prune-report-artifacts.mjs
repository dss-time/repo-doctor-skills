import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const defaultThresholdBytes = 200 * 1024;
const skipDirs = new Set([".git", "node_modules", "dist", "package-assets", ".repo-doctor"]);

function walkTextFiles(root, dir = root, results = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const relative = path.relative(root, full).split(path.sep).join("/");
    if (relative === "tests/reports" || relative.startsWith("tests/reports/")) continue;
    if (entry.isDirectory()) walkTextFiles(root, full, results);
    else if (/\.(?:md|mjs|js|json|yml|yaml)$/i.test(entry.name)) results.push(full);
  }
  return results;
}

function summarizeReportJson(raw) {
  try {
    const parsed = JSON.parse(raw.toString("utf8"));
    const summary = {};
    for (const key of ["project_version", "version", "model", "requested_model", "status", "result", "generated_at"]) {
      if (parsed && typeof parsed[key] === "string") summary[key] = parsed[key];
    }
    if (parsed?.summary && typeof parsed.summary === "object") summary.report_summary = parsed.summary;
    if (Array.isArray(parsed?.cases)) summary.case_count = parsed.cases.length;
    return summary;
  } catch {
    return {};
  }
}

export function auditReportArtifacts(root = scriptRoot, { thresholdBytes = defaultThresholdBytes } = {}) {
  const reportsDir = path.join(root, "tests", "reports");
  if (!existsSync(reportsDir)) {
    return { threshold_bytes: thresholdBytes, protected: [], archivable: [], reclaimable_bytes: 0 };
  }
  const corpus = walkTextFiles(root).map(file => ({
    relative: path.relative(root, file).split(path.sep).join("/"),
    text: readFileSync(file, "utf8"),
  }));
  const protectedEntries = [];
  const archivable = [];
  let reclaimableBytes = 0;

  const names = readdirSync(reportsDir).sort();
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    if (name === "pruned-raw-log-manifest.json" || name === "archived-reports-manifest.json") continue;
    const full = path.join(reportsDir, name);
    const stat = statSync(full);
    if (!stat.isFile() || stat.size < thresholdBytes) continue;
    const relative = `tests/reports/${name}`;
    const refs = corpus.filter(item => item.text.includes(name)).map(item => item.relative).sort();
    const record = { path: relative, bytes: stat.size, references: refs };
    if (refs.length > 0) {
      protectedEntries.push(record);
    } else {
      archivable.push(record);
      reclaimableBytes += stat.size;
    }
  }
  return {
    threshold_bytes: thresholdBytes,
    protected: protectedEntries,
    archivable,
    reclaimable_bytes: reclaimableBytes,
  };
}

export function pruneUnreferencedReports(root = scriptRoot, { apply = false, thresholdBytes = defaultThresholdBytes } = {}) {
  const audit = auditReportArtifacts(root, { thresholdBytes });
  if (!apply || audit.archivable.length === 0) {
    return { applied: false, ...audit, archived: [] };
  }
  const manifestPath = path.join(root, "tests", "reports", "archived-reports-manifest.json");
  const existing = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, "utf8"))
    : {
        schema_version: 1,
        policy: "Unreferenced oversized historical JSON reports removed from the working tree after recording SHA-256 digests and lightweight summaries. Recover exact bytes from Git history or upload original files to GitHub Release Assets.",
        entries: [],
      };
  const byPath = new Map((existing.entries ?? []).map(entry => [entry.path, entry]));
  const archived = [];
  for (const item of audit.archivable) {
    const full = path.join(root, ...item.path.split("/"));
    const bytes = readFileSync(full);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const entry = {
      path: item.path,
      bytes: bytes.length,
      sha256,
      archived_at: new Date().toISOString(),
      summary: summarizeReportJson(bytes),
    };
    byPath.set(item.path, entry);
    archived.push(entry);
    rmSync(full);
  }
  const nextManifest = {
    ...existing,
    entries: [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path)),
  };
  writeFileSync(manifestPath, JSON.stringify(nextManifest, null, 2) + "\n");
  return { applied: true, ...audit, archived };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const report = pruneUnreferencedReports(process.cwd(), { apply });
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
}
