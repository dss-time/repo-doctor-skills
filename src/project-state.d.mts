export declare const conventionFiles: readonly string[];
export declare function projectGuardPolicy(root: string): any;
export declare function validateGuardPaths(paths: string[]): string[];
export declare function initProject(root: string, options?: { apply?: boolean }): Promise<any>;
export declare function checkProject(root: string): Promise<any>;
export declare function refreshProject(root: string, options?: { apply?: boolean; expectedRevision?: number }): Promise<any>;
export declare function createProjectTask(
  root: string,
  options?: { id?: string; goal?: string; acceptance?: string[]; skill?: string | null; workflow?: string | null },
): Promise<any>;
export declare function saveProjectTask(
  root: string,
  options?: { id?: string; context?: any; expectedRevision?: number },
): Promise<any>;
export declare function listProjectTasks(root: string): Promise<any>;
export declare function inspectProjectTask(root: string, options?: { id?: string }): Promise<any>;
export declare function resumeProjectTask(root: string, options?: { id?: string }): Promise<any>;
