export type GuardHookHost = "codex" | "claude" | "cursor";
export type ShellPolicy = "strict" | "verify-and-readonly" | "advisory";
export type ChangeGuardAction = "begin" | "check" | "status";
export type InstallPreset = "recommended" | "full";
export type InstallLanguage = "en" | "zh-CN";
export type ReceiptFormat = "markdown" | "json";
export type ScarSeverity = "critical" | "high" | "medium";
export type RepoInitHost = "auto" | "claude" | "cursor" | "codex";

export interface ChangeGuardFinding {
  level: string;
  code: string;
  path?: string;
  detail?: string;
}

export interface ChangeGuardReport {
  schema_version: number;
  operation: ChangeGuardAction;
  content_fingerprint?: string;
  id: string;
  source: string;
  status: string;
  scope?: string[];
  protected_paths?: string[];
  findings: ChangeGuardFinding[];
  limitations?: string[];
  changes?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface SkillLintDiagnostic {
  path: string;
  severity: "error" | "warning";
  rule_id: string;
  message: string;
  suggestion: string;
  related_path?: string;
}

export interface SkillLintReport {
  schema_version: number;
  summary: {
    files: number;
    errors: number;
    warnings: number;
  };
  diagnostics: SkillLintDiagnostic[];
}

export interface InstallResult {
  preset: InstallPreset | "individual";
  target: string;
  skills: string[];
  installed: number;
  unchanged: number;
  pruned: string[];
  skipped: string[];
  backup: string | null;
  language: InstallLanguage;
}

export interface UninstallResult {
  target: string;
  removed: string[];
  skipped: string[];
}

export declare const shellPolicies: readonly ShellPolicy[];
export declare const recommendedSkills: readonly string[];
export declare const legacySkillSlugs: readonly string[];

export declare function validateChangeGuardId(id: string): void;
export declare function changeGuardPathLabels(relativePath: string): string[];
export declare function runChangeGuard(
  root: string,
  action: ChangeGuardAction,
  options: { id: string; scope?: string[] },
): ChangeGuardReport;
export declare function inspectGuardBaseline(
  root: string,
  id: string,
): Record<string, unknown> | null;
export declare function inspectGuardScope(
  root: string,
  scope: string[],
): Record<string, unknown>;

export declare function withinScope(relative: string, scope: string[]): boolean;
export declare function protectedPath(relative: string): boolean;
export declare function isolateWorkflow(
  root: string,
  options: {
    id: string;
    scope: string[];
    host?: GuardHookHost;
    verifyCommand?: string;
    shellPolicy?: ShellPolicy;
    snapshotDirty?: boolean;
  },
): Promise<Record<string, unknown>>;
export declare function verifyWorkflow(
  root: string,
  id: string,
  command: string[],
): { status: string; exitCode: number | null; commandDigest: string; treeDigest?: string };
export declare function readWorkflowVerification(
  root: string,
  id: string,
): {
  status: string;
  staleReason?: string | null;
  treeDigestMatched?: boolean;
  exitCode: number | null;
  commandDigest: string;
  treeDigest?: string;
} | null;
export declare function applyIsolatedWorkflow(
  root: string,
  options: {
    id: string;
    worktree?: string | null;
    apply?: boolean;
    allowUnverified?: boolean;
  },
): {
  schema_version: number;
  status: "preview_clean" | "preview_conflict" | "applied" | "conflict_saved_patch" | "no_changes";
  id: string;
  worktree: string;
  applied: boolean;
  verification_status: string;
  changed_paths: string[];
  patch_file: string | null;
};

export declare function installGuardHooks(
  root: string,
  options: {
    host: GuardHookHost;
    id: string;
    scope: string[];
    verifyCommand?: string;
    shellPolicy?: ShellPolicy;
  },
): Record<string, unknown>;
export declare function updateGuardHooks(
  root: string,
  options: {
    host: GuardHookHost;
    id: string;
    scope?: string[] | null;
    verifyCommand?: string;
    clearVerifyCommand?: boolean;
    shellPolicy?: ShellPolicy;
  },
): Record<string, unknown>;
export declare function uninstallGuardHooks(
  root: string,
  options: { host: GuardHookHost; id?: string | null },
): Record<string, unknown>;
export declare function handleGuardHook(
  host: GuardHookHost,
  stage: "pre" | "post" | "stop",
  root: string,
  id: string,
  scope: string[],
  event: Record<string, unknown>,
): Promise<Record<string, unknown>>;
export declare function isSafeReadOnlyShellCommand(
  command: string | undefined,
  root: string,
  toolCwd?: string,
): boolean;

export declare function buildVerificationReceipt(
  root: string,
  id: string,
): Promise<Record<string, unknown>>;
export declare function renderVerificationReceipt(
  receipt: Record<string, unknown>,
  format?: ReceiptFormat,
): string;
export declare function writeVerificationReceipt(
  root: string,
  destination: string,
  content: string,
): string;

export declare function lintSkills(paths?: string[], cwd?: string): SkillLintReport;
export declare function runSkillLintCli(
  args: string[],
  io?: {
    cwd?: string;
    home?: string;
    env?: Record<string, string | undefined>;
    stdout?: { write(chunk: string): unknown };
    stderr?: { write(chunk: string): unknown };
  },
): number;

export interface SkillAuditReport {
  schema_version: number;
  summary: {
    skills: number;
    implicit_skills: number;
    explicit_only_skills: number;
    errors: number;
    warnings: number;
    security_findings: number;
    routing_collisions: number;
  };
  context_tax: {
    always_loaded_description_tokens: number;
    total_description_tokens: number;
    total_body_tokens: number;
    budget_limit_tokens: number;
    top_consumers: Array<{
      name: string;
      path: string;
      implicit: boolean;
      always_loaded_tokens: number;
      description_tokens: number;
      body_tokens: number;
      companion_files: number;
    }>;
  };
  collisions: Array<{
    kind: string;
    skill_a: string;
    skill_b: string;
    similarity: number;
  }>;
  diagnostics: SkillLintDiagnostic[];
}

export declare function estimateTokens(text: string): number;
export declare function discoverInstalledSkillDirs(options?: {
  cwd?: string;
  home?: string;
  env?: Record<string, string | undefined>;
}): string[];
export declare function auditSkills(
  paths?: string[],
  options?: {
    cwd?: string;
    home?: string;
    env?: Record<string, string | undefined>;
    installed?: boolean;
  },
): SkillAuditReport;
export declare function formatSkillAuditReport(report: SkillAuditReport): string;
export declare function runSkillAuditCli(
  options: string[],
  io?: {
    cwd?: string;
    home?: string;
    env?: Record<string, string | undefined>;
    stdout?: { write(chunk: string): unknown };
    stderr?: { write(chunk: string): unknown };
  },
): number;

export interface RepoScarRecord {
  id: string;
  glob: string;
  trap: string;
  invariant: string;
  verify: string | null;
  severity: ScarSeverity;
  created_at: string;
  matched_paths?: string[];
}

export declare const scarSeverities: readonly ScarSeverity[];
export declare function validateScarId(id: string): void;
export declare function validateScarGlob(glob: string): string;
export declare function normalizeRepoRelativePath(candidate: string): string;
export declare function matchScarGlob(glob: string, candidatePath: string): boolean;
export declare function enableSharedScarsIgnore(root: string): boolean;
export declare function initRepoScars(
  root: string,
  options?: { apply?: boolean; shared?: boolean },
): Record<string, unknown>;
export declare function listRepoScars(root: string): {
  schema_version: number;
  file: string;
  initialized: boolean;
  total_scars: number;
  scars: RepoScarRecord[];
};
export declare function addRepoScar(
  root: string,
  options: {
    id: string;
    glob: string;
    trap: string;
    invariant: string;
    verify?: string | null;
    severity?: ScarSeverity;
    shared?: boolean;
    replace?: boolean;
  },
): Record<string, unknown>;
export declare function removeRepoScar(root: string, id: string): Record<string, unknown>;
export declare function matchRepoScars(
  root: string,
  candidatePaths?: string[],
): {
  schema_version: number;
  status: "matched" | "no_matches";
  queried_paths: string[];
  total_scars: number;
  matches: RepoScarRecord[];
};
export declare function formatScarContextAlert(matches: RepoScarRecord[]): string;

export declare const initHosts: readonly RepoInitHost[];
export declare function initRepository(
  root: string,
  options?: { host?: RepoInitHost; apply?: boolean; sharedScars?: boolean; subagents?: boolean },
): Promise<Record<string, unknown>>;

export declare function install(options: {
  preset?: InstallPreset;
  agent?: "codex" | "claude" | "shared";
  skill?: string | null;
  language?: InstallLanguage;
  target: string;
  prune?: boolean;
  force?: boolean;
}): Promise<InstallResult>;
export declare function uninstall(options: {
  skill?: string | null;
  all?: boolean;
  target: string;
}): Promise<UninstallResult>;

export declare function readInstallationState(target: string): Record<string, unknown> | null;
export declare function inspectInstallations(options: {
  targets: Array<{ label: string; path: string }>;
  activeSlugs?: string[];
  sourceRoot?: string;
}): Record<string, unknown>;

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, boolean>;
}

export declare const mcpTools: readonly McpToolDefinition[];
export declare function handleMcpMessage(
  message: Record<string, unknown>,
  context?: { cwd?: string; home?: string; env?: Record<string, string | undefined> },
): Promise<Record<string, unknown> | null>;
export declare function startMcpServer(options?: {
  stdin?: AsyncIterable<string | Uint8Array>;
  stdout?: { write(chunk: string | Uint8Array): boolean };
  cwd?: string;
  home?: string;
  env?: Record<string, string | undefined>;
}): Promise<number>;
