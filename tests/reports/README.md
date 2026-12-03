# Evaluation evidence retention

Keep release-gate inputs, accepted verification summaries, permission assessments, and their referenced dependencies in Git. Their historical status and hashes are not rewritten by cleanup.

Raw retries, prompts, terminal output and event streams are not release conclusions. Unreferenced historical raw artifacts have been removed from the current tree; their original paths, sizes and SHA256 values are in [the pruning manifest](pruned-raw-log-manifest.json) and [the archived reports manifest](archived-reports-manifest.json). Recover exact bytes from Git history (e.g., `git show SOURCE_COMMIT:PATH` for pruned raw logs). Git history remains intact.

Run `npm run reports:audit` to inspect oversized (`>= 200 KiB`) JSON reports and see which are referenced versus safely archivable (`node tools/prune-report-artifacts.mjs --apply`).

No artifacts were uploaded during this cleanup. Future large raw evaluations must be archived as GitHub Release Assets before publishing a summary that depends on them. Record the release tag, immutable asset URL, SHA256, model/version and outcome in the summary; retain failures and unknowns. Never replace a missing gate input with an unsupported PASS claim.

The ignore patterns prevent new temporary runs from entering Git; already tracked, referenced historical summaries remain tracked. To add a reviewed summary under an ignored directory, explicitly stage the exact file after checking its evidence dependencies.
