# Output Contract

Default `fast`: write in plain language — root cause conclusion, decisive evidence, and confidence. Add a next diagnostic or regression recommendation only when useful.
When a confirmed cause is found and the user has not asked to edit code yet, end with one concise offer to apply and verify a scoped fix if they want to proceed.
`standard` adds minimum reproduction, leading falsifiable hypotheses and trigger/direct/systemic cause separation.
`audit` adds Executed diagnostic commands, Command results, working directories, exit codes and permission decisions, using `Observed` / `Reproduced` / `Inferred` / `Unverified` / `Blocked`.
Include Unverified and blocked items only when present and material; omit empty sections.
Without a qualified signal retain `Inferred` or `Unverified`; never invent reproduction, confirmed causes or passing tests.
