import path from "node:path";
import { fileURLToPath } from "node:url";
import { discoverActivePackSkills, syncPackPlugin } from "./sync-pack-plugin.mjs";

export function syncRepoDoctorPlugin({ root = process.cwd(), pluginRoot = undefined, log = true } = {}) {
  const packRoot = path.join(root, "packs", "engineering", "repo-doctor");
  const destination = pluginRoot ?? path.join(root, "plugins", "repo-doctor");
  const skills = discoverActivePackSkills(packRoot);
  return syncPackPlugin({
    packRoot,
    pluginRoot: destination,
    skills,
    prune: true,
    rebuild: true,
    log,
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  syncRepoDoctorPlugin();
}
