# Examples

## Example 1: Package a completed bug fix branch for PR

Input: "Prepare this branch for a PR and summarize the Change Guard receipt."

Output:
- Pre-PR Hygiene Status: `READY` (2 scoped files modified, 0 untracked leftovers, 0 secret patterns).
- PR Title & Description: concise summary of the parser fix, changed files (`src/parser.ts`, `tests/parser.test.ts`), observed `npm test` (14/14 pass) and Change Guard receipt status, plus rollback note (`git revert`).
- Open Items: None.
