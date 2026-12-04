# Output Contract

Default `fast`: write in plain language — conclusion, scope, and evidence-backed P0/P1/P2 findings. Each finding includes severity, file/location, problem and impact, decisive evidence, and an actionable recommendation without duplicate fields.
State no findings briefly; add material evidence gaps only when present. Omit empty risks, blockers, and forced next steps. When confirmed P0/P1/P2 findings exist and the user has not asked to edit code yet, end with one short offer to fix the confirmed issues in scope.
`standard` adds the three axis results, validation advice and useful P3 findings.
`audit` adds sources, commands, skipped checks and permissions.
Complete all three checks; never invent findings or implement fixes.
