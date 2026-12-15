# Repo Doctor Pack

Repo Doctor is a public-safe engineering pack for repository-level AI-assisted diagnosis, review, and guarded repairs in existing repositories and dirty worktrees.

It includes all 32 active engineering Skills:

- **Guarded end-to-end repair workflows**: `debug-and-fix`, `scan-and-fix`, `review-and-harden`
- **Diagnosis & impact analysis**: `bug-root-cause-analysis`, `ci-failure-diagnosis`, `change-impact-analysis`, `performance-regression-analysis`, `dead-code-verification`
- **Code & specialist reviews**: `safe-code-review`, `security-focused-review`, `api-contract-review`, `database-migration-review`, `configuration-audit`, `project-health-check`, `release-readiness-check`
- **Scoped implementation & refactoring**: `safe-fix-implementation`, `feature-implementation`, `safe-refactoring`, `safe-test-implementation`, `test-gap-analysis`, `documentation-sync`
- **Planning, architecture & delivery hygiene**: `repo-onboarding`, `requirements-clarification`, `safe-change-plan`, `decision-prototype`, `architecture-deepening-analysis`, `architecture-decision-record`, `pr-preparation`, `session-handoff`, `multi-agent-workflow`, `repo-doctor-router`
- *(Note: `dependency-upgrade-analysis` completes the 32-Skill catalog for pre-upgrade compatibility checks.)*

## Safety & Runtime Integration

- **Read-first & proportional progression**: Routing, planning, architecture analysis, diagnosis, specialist review, PR preparation, and release-gate Skills are read-only by default. Read-only diagnostic and review Skills (`bug-root-cause-analysis`, `safe-code-review`) keep their initial turn strictly read-only and support smooth same-session transition into guarded repair when the user explicitly authorizes fixing confirmed findings in a follow-up turn.
- **Dirty-worktree surgical loop**: Guarded repair workflows integrate with `repo-doctor-skills workflow isolate`, tree-digest-bound `workflow verify` (which automatically marks receipts `STALE / edited_after_verify` if files change after verification), and zero-overlap hunk backporting via `workflow apply`.
- **Path-Scoped Repo Scars**: Writable and impact-analysis Skills consult `.repo-doctor/scars.json` (`repo-doctor-skills scars match`) only for touched paths so historical traps and invariants wake up with zero global context bloat.
