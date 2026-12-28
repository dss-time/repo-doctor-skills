# Repo Doctor v0.15.1 Patch Release

[简体中文](RELEASE_NOTES_0.15.1.zh-CN.md)

This is a stable non-prerelease patch release targeting Git tag `v0.15.1` and npm dist-tag `latest`, focused on supply-chain trust, automated OIDC provenance publishing, OpenSSF Scorecard integration, and refreshed onboarding documentation. Full-corpus Live-model validation remains **UNKNOWN** under the explicitly authorized [one-time v0.15.1 maintainer waiver](releases/RELEASE_WAIVER_0.15.1.md) (no Skill instructions changed since v0.15.0).

## Highlights

- **OIDC Provenance & Automated Release Assets**: Added `.github/workflows/release.yml` and `tools/prepare-release-assets.mjs` so tagged releases automatically run full quality gates, build/upload/verify all 42 GitHub Release assets (`39 ZIPs + SHA256SUMS + RELEASE_MANIFEST + RELEASE_NOTES`), and publish to npm with `npm publish --provenance` via Trusted Publishing.
- **OpenSSF Scorecard & SHA-Pinned Actions**: Added `.github/workflows/scorecard.yml`, pinned all GitHub Actions in `ci.yml`, `action.yml`, `release.yml`, and `scorecard.yml` to 40-character commit SHAs, and enforced SHA pinning in `tests/unit/test-ci-workflow.mjs`.
- **Security Policy & Verified README Guarantees**: Updated `SECURITY.md` with GitHub Private Vulnerability Reporting and response SLAs; refreshed `README.md` and `README.zh-CN.md` with code-verified Security & Privacy Guarantees, zero-risk `skills audit` quickstart, OpenSSF Scorecard & XERJ badges, and suitability tiers.
- **Ecosystem Audit Report & Windows CI Stabilization**: Added the anonymized 552-Skill ecosystem audit snapshot (`docs/reports/2026-12-skills-ecosystem-audit*.md`) and stabilized packed CLI tarball tests on Windows (`tests/unit/test-npm-tarball.mjs`).

See [README](../README.md) · [SECURITY](../SECURITY.md) · [CHANGELOG](../CHANGELOG.md).
