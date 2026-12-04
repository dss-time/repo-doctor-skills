# Output Format

1. **Pre-PR Hygiene Status**: `READY` or `NEEDS ATTENTION` with concrete file/line findings (scope drift, debug leftovers, secret risks, missing companion updates).
2. **PR Title & Description** (ready to paste):
   - Summary (why and what changed)
   - Scope & key files
   - Verification evidence (actual commands/results or Change Guard receipt summary; mark unrun checks `unverified`)
   - Risk & rollback notes
3. **Open Items / Unverified Scope**: List only genuine gaps; omit empty sections.
