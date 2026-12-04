## Output Contract

In `fast` and `standard` modes, write in plain language without internal workflow jargon (save Change Guard and receipt details for `audit` mode or when requested / emitted by Hooks):

1. Confirmed findings by severity and what was fixed (files and behavior).
2. Actual verification command and observed result.
3. Remaining risks, blocked items, or unverified scope (omit if none).

Include the isolated worktree or patch location when used. In `audit` mode (or when requested / emitted by Hooks), also report authorized paths, Change Guard findings, and the PR receipt path.
