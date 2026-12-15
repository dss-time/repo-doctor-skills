// Only adapt the generated document. Never rewrite a user's installed file.
export function renderClaudeSkill(document, allowImplicit) {
  if (typeof allowImplicit !== "boolean") throw new Error("Missing Claude invocation policy");
  if (allowImplicit) return document;
  const end = document.indexOf("\n---\n");
  if (!document.startsWith("---\n") || end < 0) throw new Error("Invalid generated Skill frontmatter");
  return document.slice(0, end) + "\ndisable-model-invocation: true" + document.slice(end);
}
