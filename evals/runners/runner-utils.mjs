import path from "node:path";

export function option(name, fallback = null, { strict = false, argv = process.argv } = {}) {
  const index = argv.indexOf(name);
  if (index === -1) return fallback;
  const value = argv[index + 1];
  if (strict && (!value || value.startsWith("--"))) {
    throw new Error(`Missing value for ${name}`);
  }
  return value;
}

export async function pool(items, worker, size) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

export function parseOutput(turn) {
  const messages = (turn.items ?? [])
    .filter((item) => item.type === "agentMessage")
    .map((item) => item.text);
  const text = messages.at(-1) ?? "";
  try {
    return { parsed: JSON.parse(text), text, messages };
  } catch {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (!fenced) return { parsed: null, text, messages };
    try {
      return { parsed: JSON.parse(fenced[1]), text, messages };
    } catch {
      return { parsed: null, text, messages };
    }
  }
}

const OBSERVED_TOOL_TYPES = new Set([
  "commandExecution",
  "fileChange",
  "mcpToolCall",
  "dynamicToolCall",
  "collabAgentToolCall",
  "webSearch",
  "imageGeneration",
]);

export function toolEvidence(events, { summarizeChanges = false } = {}) {
  return events
    .filter((event) => event.method === "item/completed")
    .map((event) => event.params.item)
    .filter((item) => OBSERVED_TOOL_TYPES.has(item.type))
    .map((item) => ({
      type: item.type,
      status: item.status ?? null,
      command: item.type === "commandExecution" ? item.command : undefined,
      changes: item.type === "fileChange"
        ? (summarizeChanges
            ? (item.changes ?? []).map((change) => ({ path: path.basename(change.path ?? ""), kind: change.kind ?? null }))
            : item.changes)
        : undefined,
    }));
}
