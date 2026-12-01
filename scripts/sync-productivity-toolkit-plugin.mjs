import path from "node:path";
import { syncPackPlugin } from "./sync-pack-plugin.mjs";

const root = process.cwd();
const interfaces = {
  "report-writer": {
    shortDescription: "Draft a structured, evidence-based report.",
    defaultPrompt: "Use $report-writer. Draft a report from this material and distinguish evidence from inference.",
  },
  "research-brief": {
    shortDescription: "Cross-check sources and produce a research brief.",
    defaultPrompt: "Use $research-brief. Research this question, cite sources, and flag any evidence gaps.",
  },
  "meeting-notes-to-actions": {
    shortDescription: "Extract decisions, actions, owners, and due dates.",
    defaultPrompt: "Use $meeting-notes-to-actions. Extract decisions and actions. Mark unassigned owners and dates TBD.",
  },
  "presentation-outline": {
    shortDescription: "Outline a presentation for a specific audience and goal.",
    defaultPrompt: "Use $presentation-outline. Create a slide-by-slide outline for this audience.",
  },
  "content-consistency-check": {
    shortDescription: "Compare facts, figures, terms, and links across materials.",
    defaultPrompt: "Use $content-consistency-check. Compare these materials and report discrepancies with the source evidence.",
  },
};

syncPackPlugin({
  packRoot: path.join(root, "packs", "productivity", "productivity-toolkit"),
  pluginRoot: path.join(root, "plugins", "productivity-toolkit"),
  interfaces,
  prune: true,
});
