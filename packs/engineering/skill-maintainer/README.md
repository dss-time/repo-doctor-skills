# Skill Maintainer Pack

Skill Maintainer contains two public-safe workflows for repository and ecosystem Skill maintainers:

- `skill-authoring` creates or updates one well-scoped AI Skill through the repository's existing scaffold and build system.
- `skill-quality-audit` performs a strictly read-only, evidence-backed pre-release audit of a Skill, Pack, plugin, or Skills repository.

Pair these workflows with deterministic CLI gates:

- `npx repo-doctor-skills skills lint [PATH ...] --strict` for frontmatter schema, budget, negative-routing exclusion, and permission-boundary checks.
- `npx repo-doctor-skills skills audit [PATH ... | --installed] --strict` for supply-chain security scanning (hidden Bidi/Tag Unicode, `curl | sh` or obfuscated execution payloads, sensitive host credential paths), cross-library routing collisions, and per-turn context token tax accounting.

The pack separates deterministic validation from model judgment and contains no private implementation, customer information, credentials, or restricted business logic.
