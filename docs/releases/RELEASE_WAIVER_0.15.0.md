# v0.15.0 one-time release waiver

- stable release target: 0.15.0
- live model status: UNKNOWN
- maintainer waiver: explicitly authorized
- waiver scope: v0.15.0 only
- waiver scope identifier: live-model-and-coordination-status-only
- authorization date: 2026-12-15

The maintainer explicitly authorized publishing v0.15.0 as a stable release without additional live-model or coordination model runs. Full-corpus Live-model validation is therefore recorded as UNKNOWN and independent coordination acceptance as incomplete, never PASS. This waiver applies once to v0.15.0 only. It does not waive deterministic tests, static typecheck, schema validation, security checks, permission checks, skill-lint strict checks, skills-audit strict checks, build integrity, cross-platform CI, or known blocking defects. Future versions can use the new `CORE_VERIFIED` tiered gate or full-corpus `PASS` runs.
