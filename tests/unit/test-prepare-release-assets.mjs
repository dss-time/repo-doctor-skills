import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

test("asset preparation never clears an existing project or output directory", t => {
  const root = mkdtempSync(path.join(tmpdir(), "rd-assets-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ["dist/chatgpt-skills", "docs", "tools", "existing"]) mkdirSync(path.join(root, dir), { recursive: true });
  const tool = path.join(root, "tools/prepare-release-assets.mjs");
  copyFileSync(new URL("../../tools/prepare-release-assets.mjs", import.meta.url), tool);
  writeFileSync(path.join(root, "package.json"), '{"version":"1.0.0"}');
  writeFileSync(path.join(root, "docs/RELEASE_NOTES_1.0.0.md"), "notes");
  writeFileSync(path.join(root, "dist/chatgpt-skills/fixture.zip"), "zip");
  const userFile = path.join(root, "existing/work.txt");
  writeFileSync(userFile, "preserve");
  const run = (...args) => spawnSync(process.execPath, [tool, ...args], { cwd: root, encoding: "utf8" });
  for (const args of [[], [""], [" "], ["--tag", "v1.0.0"], ["."], ["existing"], ["dist/chatgpt-skills"]]) {
    assert.notEqual(run("--out-dir", ...args).status, 0);
    assert.equal(readFileSync(userFile, "utf8"), "preserve");
  }
  symlinkSync(path.join(root, "existing"), path.join(root, "redirect"), "junction");
  assert.notEqual(run("--out-dir", "redirect").status, 0);
  assert.equal(readFileSync(userFile, "utf8"), "preserve");
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const out = path.join(root, "dist/release-assets");
  assert.equal(readdirSync(out).length, 4);
  writeFileSync(path.join(out, "extra"), "keep");
  assert.notEqual(run().status, 0);
  assert.equal(readFileSync(path.join(out, "extra"), "utf8"), "keep");
  assert.equal(run("--out-dir", "fresh").status, 0);
});
