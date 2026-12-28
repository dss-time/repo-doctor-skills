# Agent Skills Ecosystem Audit Snapshot (December 2026)

[简体中文](2026-12-skills-ecosystem-audit.zh-CN.md)

An offline, read-only audit of **7 popular public Agent Skill repositories (552 Skills total)** using `npx repo-doctor-skills skills audit --json` (`v0.15.0`). All repositories are anonymized in this aggregate report; static security alerts were manually triaged to separate operational hygiene risks from documentation/test-fixture false positives.

## Key Findings

| Metric | Observed Value | Takeaway |
| --- | --- | --- |
| Repositories / Skills scanned | **7 repos / 552 Skills** | Spans single-purpose Skills, engineering packs, and large community collections |
| Always-loaded (`implicit`) Skills | **548 / 552 (99.3%)** | Only **4 Skills (0.7%)** opt into explicit-only invocation (`disable-model-invocation: true`) |
| Always-loaded frontmatter context tax | **~39,499 tokens/turn** total (avg **~71.6 tok/Skill**) | **2 of 7 repos (28.6%)** exceed a 4,500 tok/turn budget on their own (**~27,039** and **~8,454 tok/turn**) |
| Skill body volume | **~1.13M tokens** total (avg **~2,056 tok/Skill**) | Loaded on demand, but bloated descriptions still tax every single turn |
| Duplicate Skill names (`routing.duplicate-name`) | **30 collisions** across 3 repos | Silent name shadowing when installing full collections |
| Greedy catch-all routing (`routing.greedy-catch-all`) | **2 Skills** | Broad triggers compete with narrower Skills |

## Security & Supply-Chain Signals (Static Scan + Manual Triage)

| Rule ID | Raw Static Hits | Manual Triage Assessment |
| --- | --- | --- |
| `security.embedded-credential` | 229 | Predominantly synthetic examples, templates, and security-audit fixtures; still warrants pre-load review to ensure no real keys slip into public Skills |
| `security.sensitive-host-path` | 9 | References to `~/.ssh`, `~/.aws`, or credential stores without a nearby explicit prohibition |
| `security.prompt-override` | 6 | Primarily quoted prompt-injection examples inside security-scanner and prompt-engineering Skills (false positives for malicious intent, useful reminder to isolate untrusted examples) |
| `security.pipe-to-shell` | 4 | Operational/setup snippets piping remote URLs into a shell (`curl \| sh`) inside install or cluster docs — supply-chain hygiene risk even when non-malicious |
| `security.hidden-unicode` | 2 | Intentional Bidi characters inside an i18n pseudo-localization script (verified non-malicious) |

**No confirmed malicious backdoors** were found in this top-starred sample. The biggest practical risks for everyday users installing popular Skill packs are **severe per-turn context-token bloat**, **duplicate Skill name shadowing**, and **uninspected `curl | sh` / credential-path instructions**.

## Reproduce on Your Own Installed Skills

Run a strictly read-only, offline check against the Skills already on your machine:

```bash
npx repo-doctor-skills skills audit --installed
```

Or enforce it in CI with the Repo Doctor GitHub Action (`mode: skills-audit`, `strict: "true"`). See [README](../../README.md) and [SECURITY.md](../../SECURITY.md).
