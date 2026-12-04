import path from "node:path";
import { fileURLToPath } from "node:url";
import { syncPackPlugin } from "./sync-pack-plugin.mjs";

const root = process.cwd();

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  syncPackPlugin({
    packRoot: path.join(root, "packs", "productivity", "productivity-toolkit"),
    pluginRoot: path.join(root, "plugins", "productivity-toolkit"),
    prune: true,
  });
}
