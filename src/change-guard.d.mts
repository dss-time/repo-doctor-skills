export declare function validateChangeGuardId(id: string): void;
export declare function changeGuardPathLabels(relativePath: string): string[];
export declare function assertPrivateGuardState(root: string, filename?: string): void;
export declare function inspectGuardBaseline(root: string, id: string): any;
export declare function inspectGuardScope(root: string, scope: string[]): any;
export declare function runChangeGuard(
  root: string,
  action: "begin" | "check" | "status",
  options: { id: string; scope?: string[] },
): any;
