## Output Contract

In `fast` and `standard` modes, write for the user in plain language without internal workflow jargon (omit terms like Scope Gate, Change Guard, or PR receipt unless requested or emitted by Hooks):

1. Confirmed cause and what changed (files and behavior).
2. Actual check run and observed result.
3. Remaining gaps or risks (omit if none).

Include the isolated worktree or patch location when used. In `audit` mode (or when requested / emitted by Hooks), also include the verification receipt path and Change Guard summary.
