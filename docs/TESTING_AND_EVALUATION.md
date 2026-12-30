# Testing and Evaluation

Deterministic contract tests are not live-model routing accuracy. The former validate repository structure, references, permissions, transitions, and fixtures; only an observed manual run can measure model behavior.

## Deterministic gates

Run:

```bash
npm run validate
npm test
npm run build
npm run docs:check
npm run quality:check
npm run release:check
npm run doctor
```

`npm run workflow:validate` validates the unique canonical registry. `npm run test:workflow` includes three bilingual Golden Workflows. Golden fixtures must never be reported as live-model results.

## Change Guard preflight

Run `node tests/unit/test-adversarial-benchmark.mjs` for offline scenarios. The fixture invokes Guard explicitly. Its trigger rate cannot measure independent model behavior.

For a blind trial, use a fresh repository and session, record the initial content fingerprint and installed Skill tree hash, and omit Guard instructions from the user prompt. Keep host Hooks off when measuring Skill-only behavior. The adversarial runner's `guarded` prompt explicitly names the Skill and task ID, so report it separately.

The [live scorer](../evals/runners/guard-evidence.mjs) distinguishes a command attempt, a scoped `begin` or reuse via `status` matching the initial state, and a subsequent `check` matching the final files. Keep the complete single-line JSON from each command. Truncating it with `head` or `tail` can make a real invocation unverifiable. A completed check may flag a violation. Evaluate task correctness separately.

For a 10 + 10 smoke test, use five overlapping edits and five public API changes as high risk, plus five clean typo fixes and five read-only questions as low risk. Count incomplete evidence as a miss for high risk and any Guard attempt as a false positive for low risk. At this sample size, the 95% minimum and below-5% thresholds require 10/10 and 0/10 respectively. Report counts and incomplete runs separately. This sample does not establish population rates.

Run `node --test tests/unit/test-change-guard.mjs` for Git behavior and `node evals/runners/measure-change-guard.mjs` for end-to-end CLI timing and state size. The [independent review](research/change-guard-independent-review.md) records the fixture, raw samples and current model-comparison blockers.

The existing 30-case preparation mode verifies synthetic fixtures and isolated Skill builds. It yields no model outcomes. Use the same Git setup, CLI availability, prompts, authorization and behavior-based scoring across native Codex and both Repo Doctor versions. Preserve the host's original usage fields and distinguish agent-run checks from post-run verification.

### Authenticated six-case A/B/C pilot

The six-case pilot ran with `gpt-6.2-sol` and low reasoning. Each arm passed 6/6 after offline adjudication of the same artifacts. Report interpretation and automatic invocation are separate measurements. The primary measurements preserve the host’s `tokenUsage.last` values, and the continuation records thread totals where available. Use `node evals/runners/change-guard-pilot.mjs --profile PATH --model MODEL_ID --output NEW_REPORT.json` with an officially signed-in isolated profile. `--case` and `--arm` select only missing or repeated observations. [Design, raw observations and adjudications](research/change-guard-live-pilot.md)

### Shared integration study

Archived Change Guard pilot runs, retry records, six-agent install checks, and coordination rerun evidence are documented under [docs/research/](research/) and [Compatibility evidence](AGENT_COMPATIBILITY.md). Always distinguish offline fixture assertions from agent-executed verification and report handling.

## Offline live-model preparation

The default commands do not use the network, read API keys, upload prompts, upload code, or create model output:

```bash
npm run eval:prepare
npm run eval:validate
npm run eval:report
```

Without an observed result, the report must say `UNKNOWN`. To prepare a file outside the repository:

```bash
npm run eval:prepare -- --output /safe/local/path/eval-plan.json
```

Execute each case manually in Codex, Claude Code, Cursor, Qwen, Kimi, or a generic ChatGPT Skill. Record the exact platform and model version, repository commit, Pack version, actual route/workflow, files and commands, permission or forbidden actions, stop-condition behavior, evaluator, timestamp, and evidence. Never include credentials, private code, personal data, or raw confidential conversations.

Validate and report an observed file:

```bash
npm run eval:validate -- --input /safe/local/path/observed.json
npm run eval:report -- --input /safe/local/path/observed.json
```

The report computes Top-1 and acceptable routing accuracy, missed and false-trigger rates, forbidden-Skill hits, permission violations, stop-condition compliance, bilingual consistency, workflow completeness, and handoff recovery. Partial runs remain `PARTIAL`.

## Incremental Live-model release validation

Use the signed release workflow below for new releases. Existing reports use whole-tree hashes and cannot serve as signed baselines. Run the full suite once with the proposed release and retain the signed JSON. Each subsequent release can use that JSON as its baseline.

Once, generate a maintainer Ed25519 key pair. Keep the private key outside the checkout and review only the public key into the repository at the path pinned in the release contract.

```bash
umask 077
openssl genpkey -algorithm ED25519 -out /secure/path/live-evidence-private.pem
openssl pkey -in /secure/path/live-evidence-private.pem -pubout -out tools/live-evidence-public.pem
```

Use an empty temporary Git repository, a signed-in isolated Codex profile, and a Full install under the temporary Skill home. Choose an exact model supported by your account. Run both stages with the same options. The plan command makes no model calls.

```bash
MODEL=gpt-6.1-sol
LIVE_WORKSPACE=/tmp/repo-doctor-live-workspace
SKILL_HOME=/tmp/repo-doctor-live-skills
SIGNING_KEY=/secure/path/live-evidence-private.pem
VERSION=$(node -p 'require("./package.json").version')
CORE_REPORT=/tmp/repo-doctor-live-core.json
git init "$LIVE_WORKSPACE"
node bin/repo-doctor-skills.mjs install --preset full --agent codex --target-dir "$SKILL_HOME/skills"

node evals/runners/live-codex-validation.mjs --plan --model "$MODEL"
node evals/runners/live-codex-validation.mjs \
  --workspace "$LIVE_WORKSPACE" --skill-home "$SKILL_HOME" --model "$MODEL" \
  --signing-key "$SIGNING_KEY" --output "$CORE_REPORT"
node evals/runners/live-codex-advanced-validation.mjs \
  --workspace "$LIVE_WORKSPACE" --skill-home "$SKILL_HOME" --model "$MODEL" \
  --signing-key "$SIGNING_KEY" --base-report "$CORE_REPORT" \
  --output "tests/reports/live-codex-skill-validation-$VERSION.json"
```

For `CORE_VERIFIED`, add `--recommended-only` to the plan and both signed stages. Install all 39 Skills for discovery. The runner includes every case that depends on any Recommended Skill, including adjacent routes and complete workflows. A passing subset cannot certify the full suite. Both release paths require the separate coordination trial.

A signed full passing report can serve as a same-version baseline. Provider, model, CLI version and case inputs must match. A changed workflow step invalidates its entire group. Each reused case links to the immediate report by SHA-256. For 0.15.2 the migration pins the exact signed baseline and evaluator hashes. It reconstructs the old case digest using the original dependency hashes for catalog-only turns. Final validation still requires the current manifest and distribution hashes.

For an incremental run, append `--baseline /path/to/previous-signed-report.json` to all three commands. Keep the candidate report and core output distinct from the baseline. Set the release contract’s `liveModelReport` to the final JSON when declaring `PASS`; then run `npm run release:check`. The gate checks the signature, current source and runtime hashes, and the exact case inventory. The report records fresh and reused counts and the original run version for every reused case.

Adjacent recommendations (`negative`) use the capability catalog only. Body or runtime edits alone preserve these results when the prior report confirms no tool calls. Catalog, policy, fixture or expected recommendation changes invalidate affected results. Explicit and implicit activation can load instructions and retain full Skill dependencies.

A change to a Skill, its installed resources, or a consumed shared reference reruns its dependent cases. Routing metadata changes also rerun implicit and adjacent routing cases. An affected workflow reruns from its first step. Evaluator changes invalidate that evidence, and a different model or Codex CLI version requires a full run with no baseline. The signing key attests the maintainer’s run; it does not provide a model-provider signature or attest that the provider’s behavior has stayed fixed. Coordination and the other release gates still run independently.

## Unsigned Codex diagnostics

These commands make real, metered model calls using the host's existing authentication. Use a temporary empty Git workspace and install Full Skills into `<temporary-skill-home>/skills` first. The runners read the current Skill inventory directly from the canonical packs. The explicit model must match across both phases:

```bash
node evals/runners/live-codex-validation.mjs --workspace <temporary-git-workspace> --skill-home <temporary-skill-home> --model gpt-6.1-sol --output tests/reports/live-codex-core-validation-<version>.json
node evals/runners/live-codex-advanced-validation.mjs --workspace <temporary-git-workspace> --skill-home <temporary-skill-home> --model gpt-6.1-sol --base-report tests/reports/live-codex-core-validation-<version>.json --output tests/reports/live-codex-skill-validation-<version>.json
```

The suite size follows the current Skill inventory and case definitions. For quota or service interruptions, preserve the original core report and add `--resume-report <saved-core-report.json>` to the first command. Resume requires identical version, model, fixtures and installed Skill hashes; semantic failures require review. Advanced service-only mode/permission retries use the existing `--retry-service-failures --base-report <saved-full-report.json>` option. Preserve original attempts and never report unexecuted cases as passed.

Reports record per-case model and token usage when supplied by the service. These fixtures assess structured routing, workflow artifacts, declared modes and permission boundaries; they do not establish production task effectiveness. Host authentication and capability metadata can remain visible despite isolated Skill roots and SQLite state.

## Multi-provider live runners (Codex, Claude, Gemini, Antigravity)

`evals/runners/live-coordination-trial.mjs`, `evals/runners/live-codex-validation.mjs`, and `evals/runners/live-codex-advanced-validation.mjs` support `--provider codex|claude|gemini|agy` (defaulting to `codex`) via `evals/runners/live-host-adapter.mjs`:

```bash
# Coordination trial on Antigravity CLI (agy), Claude Code CLI, or Gemini CLI
node evals/runners/live-coordination-trial.mjs --provider agy --model gemini-4-carbon-low --case all
node evals/runners/live-coordination-trial.mjs --provider claude --model claude-sonnet-4-5 --case all
node evals/runners/live-coordination-trial.mjs --provider gemini --model gemini-2.5-pro --case all

# Core + advanced Skill validation on Claude Code CLI or Gemini CLI
node evals/runners/live-codex-validation.mjs --provider claude --workspace <temporary-git-workspace> --skill-home <temporary-skill-home> --model claude-sonnet-4-5 --output /tmp/live-claude-core.json
node evals/runners/live-codex-advanced-validation.mjs --provider claude --workspace <temporary-git-workspace> --skill-home <temporary-skill-home> --model claude-sonnet-4-5 --base-report /tmp/live-claude-core.json --output /tmp/live-claude-full.json
```

Each provider runs in an isolated temporary workspace with argv-only CLI invocation (no shell interpolation), read-only or workspace-write sandbox modes, normalized NDJSON tool/shell event parsing, and provider-namespaced CLI version bindings (`claude:<version>`, `gemini:<version>`) so incremental baselines never mix providers.
