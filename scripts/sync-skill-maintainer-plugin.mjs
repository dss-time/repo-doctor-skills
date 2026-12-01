import path from "node:path";
import { syncPackPlugin } from "./sync-pack-plugin.mjs";

const root = process.cwd();
const interfaces = {
  "skill-authoring": {
    shortDescription: "Create or update a scoped Skill using the repository template.",
    defaultPrompt: "Use $skill-authoring. Create or update a scoped Skill using this repository’s conventions.",
  },
  "skill-quality-audit": {
    shortDescription: "Audit Skill structure, triggering, safety, and packaging.",
    defaultPrompt: "Use $skill-quality-audit. Audit this Skill for release readiness without editing it.",
  },
};

syncPackPlugin({
  packRoot: path.join(root, "packs", "engineering", "skill-maintainer"),
  pluginRoot: path.join(root, "plugins", "skill-maintainer"),
  interfaces,
});
