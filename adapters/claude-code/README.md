# Claude Code Adapter

Claude Code adapter output should render each canonical skill into:

```text
.claude/skills/<skill-name>/SKILL.md
```

## Mapping

- `skill.yaml` frontmatter becomes `name` and `description` (with Chinese trigger hints appended), plus `disable-model-invocation: true` for explicit-only Skills.
- `instructions.en.md` becomes the main body.
- `output.en.md` is appended under an output contract heading.
- `npx repo-doctor-skills init --subagents --apply` optionally writes physically tool-locked read-only native subagents (`rd-readonly-scanner.md`, `rd-independent-verifier.md`) under `.claude/agents/`.

## Safety

Do not grant file writes, shell access, network access, or destructive actions unless the canonical skill metadata allows them.
