import path from "node:path";
import { fileURLToPath } from "node:url";
import { discoverActivePackSkills, syncPackPlugin } from "./sync-pack-plugin.mjs";

const interfaces = {
  "scan-and-fix": {
    shortDescription: "Scan a repository and verify one scoped, isolated repair.",
    defaultPrompt: "Use $scan-and-fix to scan this repository and verify an approved repair.",
  },
  "debug-and-fix": {
    shortDescription: "Diagnose a concrete failure and verify an isolated fix.",
    defaultPrompt: "Use $debug-and-fix to diagnose this failure and run the smallest regression check.",
  },
  "review-and-harden": {
    shortDescription: "Review a diff, fix confirmed findings, and produce a PR receipt.",
    defaultPrompt: "Use $review-and-harden to review this diff and verify scoped hardening.",
  },
  "pr-preparation": {
    shortDescription: "Audit branch hygiene, summarize receipts, and draft a PR description.",
    defaultPrompt: "Use $pr-preparation to run a read-only pre-PR hygiene check and draft a structured PR description.",
  },
  "safe-refactoring": {
    shortDescription: "Refactor code in small behavior-preserving steps with test verification.",
    defaultPrompt: "Use $safe-refactoring to improve internal structure within the approved scope while preserving behavior.",
  },
  "multi-agent-workflow": {
    shortDescription: "Choose and coordinate single-agent or multi-agent execution.",
    defaultPrompt: "Use $multi-agent-workflow. Choose single or multi mode, reuse existing Skills, and verify integration.",
  },
  "feature-implementation": {
    shortDescription: "Deliver and verify approved feature slices.",
    defaultPrompt: "Use $feature-implementation. Implement the approved feature in verifiable slices within the agreed scope.",
  },
  "repo-doctor-router": {
    shortDescription: "Recommend a Repo Doctor Skill or registered workflow.",
    defaultPrompt: "Use $repo-doctor-router. Recommend the next Skill or registered workflow without executing it.",
  },
  "repo-onboarding": {
    shortDescription: "Map an unfamiliar repository, its entry points, and commands.",
    defaultPrompt: "Use $repo-onboarding. Help me understand this repository, its entry points, and how to run it.",
  },
  "requirements-clarification": {
    shortDescription: "Resolve requirements or turn settled decisions into a testable spec.",
    defaultPrompt: "Use $requirements-clarification. Choose clarification or specification based on what has already been decided.",
  },
  "decision-prototype": {
    shortDescription: "Test a logic or UI decision with a disposable prototype.",
    defaultPrompt: "Use $decision-prototype. Test this decision with a minimal prototype for evaluation only.",
  },
  "bug-root-cause-analysis": {
    shortDescription: "Reproduce a bug and trace the evidence to its root cause.",
    defaultPrompt: "Use $bug-root-cause-analysis. Reproduce this bug and identify its root cause without implementing a fix.",
  },
  "project-health-check": {
    shortDescription: "Assess repository health across engineering and release risks.",
    defaultPrompt: "Use $project-health-check. Assess this repository and report findings with priorities.",
  },
  "safe-code-review": {
    shortDescription: "Review code changes and prioritize actionable findings.",
    defaultPrompt: "Use $safe-code-review. Review these changes and report actionable findings without editing files.",
  },
  "change-impact-analysis": {
    shortDescription: "Trace dependencies, compatibility, risks, and test impact.",
    defaultPrompt: "Use $change-impact-analysis. Analyze the impact of this proposed change before any edits.",
  },
  "safe-change-plan": {
    shortDescription: "Plan scoped changes with clear validation and rollback steps.",
    defaultPrompt: "Use $safe-change-plan. Turn the agreed scope into atomic steps or independently verifiable work items.",
  },
  "test-gap-analysis": {
    shortDescription: "Map behavior to existing tests and prioritize coverage gaps.",
    defaultPrompt: "Use $test-gap-analysis. Identify and prioritize the coverage gaps in this change without writing tests.",
  },
  "safe-test-implementation": {
    shortDescription: "Add focused tests using the appropriate test mode.",
    defaultPrompt: "Use $safe-test-implementation. Add focused tests in the appropriate mode while keeping production code intact.",
  },
  "ci-failure-diagnosis": {
    shortDescription: "Find the first credible cause of a CI failure.",
    defaultPrompt: "Use $ci-failure-diagnosis. Find the first credible CI failure without editing files or exposing secrets.",
  },
  "documentation-sync": {
    shortDescription: "Sync affected documentation with confirmed behavior.",
    defaultPrompt: "Use $documentation-sync. Update only the documentation affected by this confirmed change.",
  },
  "release-readiness-check": {
    shortDescription: "Assess release readiness with read-only evidence.",
    defaultPrompt: "Use $release-readiness-check. Assess this release candidate and report a decision without releasing it.",
  },
  "dependency-upgrade-analysis": {
    shortDescription: "Assess breaking changes, compatibility, and rollback options.",
    defaultPrompt: "Use $dependency-upgrade-analysis. Analyze this dependency upgrade, including validation and rollback, without changing dependencies.",
  },
  "api-contract-review": {
    shortDescription: "Review API contracts and assess compatibility across callers.",
    defaultPrompt: "Use $api-contract-review. Review compatibility and versioning risks in this API change without editing the API.",
  },
  "database-migration-review": {
    shortDescription: "Review migration safety, reversibility, and rollout order.",
    defaultPrompt: "Use $database-migration-review. Review this migration and its rollout plan without running it.",
  },
  "dead-code-verification": {
    shortDescription: "Verify whether code is unused using static and runtime evidence.",
    defaultPrompt: "Use $dead-code-verification. Check whether this code can be removed safely without deleting it.",
  },
  "security-focused-review": {
    shortDescription: "Review scoped security risks and report supporting evidence.",
    defaultPrompt: "Use $security-focused-review. Review this scope for security risks and report evidence and unknowns.",
  },
  "performance-regression-analysis": {
    shortDescription: "Diagnose a performance regression using measurements.",
    defaultPrompt: "Use $performance-regression-analysis. Analyze this performance regression and propose a validation experiment.",
  },
  "architecture-deepening-analysis": {
    shortDescription: "Analyze interface friction and compare architecture options.",
    defaultPrompt: "Use $architecture-deepening-analysis. Compare architecture improvements and migration options without implementing them.",
  },
  "architecture-decision-record": {
    shortDescription: "Record an architecture decision and its consequences.",
    defaultPrompt: "Use $architecture-decision-record. Create or update the ADR using the repository conventions.",
  },
  "configuration-audit": {
    shortDescription: "Audit configuration sources, precedence, and drift.",
    defaultPrompt: "Use $configuration-audit. Audit configuration without changing it or exposing credential values.",
  },
  "session-handoff": {
    shortDescription: "Prepare a redacted handoff and a prompt to resume the session.",
    defaultPrompt: "Use $session-handoff. Summarize this session and provide a redacted resume prompt.",
  },
  "safe-fix-implementation": {
    shortDescription: "Implement and verify one scoped production fix.",
    defaultPrompt: "Use $safe-fix-implementation. Implement and verify one fix for the confirmed issue.",
  },
};

export function syncRepoDoctorPlugin({ root = process.cwd(), pluginRoot, log = true } = {}) {
  const packRoot = path.join(root, "packs", "engineering", "repo-doctor");
  const destination = pluginRoot ?? path.join(root, "plugins", "repo-doctor");
  const skills = discoverActivePackSkills(packRoot);
  return syncPackPlugin({
    packRoot,
    pluginRoot: destination,
    skills,
    interfaces,
    prune: true,
    rebuild: true,
    log,
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  syncRepoDoctorPlugin();
}
