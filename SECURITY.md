# Security Policy

Repo Doctor Skills is a security-focused project for AI coding agents. All Skill specifications, workflows, CLI commands, Hooks, and MCP tools are maintained in public and must remain safe to audit and run offline.

## Reporting a Vulnerability

**Do not open a public GitHub issue** for security vulnerabilities, supply-chain risks, sandbox/scope bypasses, secrets exposure, or sensitive workflow leakage.

Please report vulnerabilities privately using **GitHub Private Vulnerability Reporting**:

- Report URL: https://github.com/dss-time/repo-doctor-skills/security/advisories/new
- Supported versions: latest published `0.x` stable release on `main` and npm `latest`.

### Response Expectations

- **Acknowledgement**: within 72 hours of receiving a private report.
- **Triage & fix plan**: within 7 days for confirmed medium/high/critical issues.
- **Coordinated disclosure**: we will credit reporters (unless anonymity is requested) and publish a fix and release advisory before public disclosure.

## Verifying Releases & Supply Chain

- **GitHub Release assets**: every tagged Release ships `SHA256SUMS-<tag>.txt`, `Repo-Doctor-Skills-<tag>-RELEASE_MANIFEST.txt`, and deterministic per-Skill ZIP archives. Verify downloaded archives against `SHA256SUMS-<tag>.txt` or run `npm run release:verify-remote`.
- **npm package provenance**: releases published via `.github/workflows/release.yml` use OIDC provenance (`npm publish --provenance`). Verify with `npm audit signatures` once installed.
- **Third-party Skills**: run `npx repo-doctor-skills skills audit --installed` (read-only, offline) before loading external Skills into your agent.

## Public Repository Rules

Do not commit:

- API keys, tokens, secrets, credentials, or connection strings.
- Company-internal workflows, templates, data, or customer examples.
- Paid data source integration logic.
- Finance, stock, or investment strategy implementation details.
- Any `internal-only`, `private`, or `confidential` actual content.

## Skill Safety

Public Skills default to read-only analysis unless their purpose explicitly requires scoped, verified edits. Destructive actions are prohibited by default and must not be enabled in public example Skills.
