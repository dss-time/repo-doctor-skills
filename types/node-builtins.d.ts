interface ImportMeta {
  url: string;
}

declare var process: {
  argv: string[];
  env: Record<string, string | undefined>;
  platform: string;
  pid: number;
  execPath: string;
  version: string;
  versions: Record<string, string | undefined>;
  exitCode?: number;
  cwd(): string;
  exit(code?: number): never;
  stdin: AsyncIterable<string | Uint8Array>;
  stdout: { write(chunk: string | Uint8Array): boolean };
  stderr: { write(chunk: string | Uint8Array): boolean };
};

declare var Buffer: {
  from(value: string | Uint8Array | ArrayLike<number>, encoding?: string): Uint8Array & {
    equals(other: Uint8Array): boolean;
    toString(encoding?: string): string;
    includes(value: number | string | Uint8Array): boolean;
    subarray(start?: number, end?: number): Uint8Array;
  };
  alloc(size: number): any;
  allocUnsafe(size: number): any;
  concat(list: Uint8Array[]): any;
  byteLength(value: string | Uint8Array, encoding?: string): number;
  isBuffer(value: unknown): value is Uint8Array;
};

declare var console: {
  log(...args: unknown[]): void;
  error(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  dir(item?: unknown, options?: Record<string, unknown>): void;
};

declare function setTimeout(callback: (...args: any[]) => void, ms?: number, ...args: any[]): any;
declare function clearTimeout(id?: any): void;

declare module "../package-assets/skill-lint-yaml/index.js" {
  const yaml: any;
  export default yaml;
}

declare module "node:fs/promises" {
  export function readFile(path: any, options?: any): Promise<any>;
  export function writeFile(path: any, data: any, options?: any): Promise<void>;
}

declare class TextDecoder {
  constructor(label?: string, options?: { fatal?: boolean; ignoreBOM?: boolean });
  decode(input?: Uint8Array): string;
}

declare class URL {
  constructor(input: string, base?: string | URL);
  href: string;
  pathname: string;
}

declare function structuredClone<T>(value: T): T;

declare module "node:child_process" {
  export function spawnSync(command: string, args?: readonly string[], options?: Record<string, unknown>): any;
  export function execFileSync(command: string, args?: readonly string[], options?: Record<string, unknown>): any;
}

declare module "node:crypto" {
  export function createHash(algorithm: string): any;
  export function randomBytes(size: number): any;
  export function randomUUID(): string;
}

declare module "node:fs" {
  export const constants: Record<string, number>;
  export function chmodSync(path: any, mode: number): void;
  export function closeSync(fd: number): void;
  export function copyFileSync(src: any, dest: any, mode?: number): void;
  export function cpSync(src: any, dest: any, options?: Record<string, unknown>): void;
  export function existsSync(path: any): boolean;
  export function fstatSync(fd: number, options?: Record<string, unknown>): any;
  export function fsyncSync(fd: number): void;
  export function lstatSync(path: any, options?: Record<string, unknown>): any;
  export function mkdirSync(path: any, options?: Record<string, unknown>): string | undefined;
  export function mkdtempSync(prefix: string): string;
  export function openSync(path: any, flags: number | string, mode?: number): number;
  export function readdirSync(path: any, options?: Record<string, unknown>): any[];
  export function readFileSync(path: any, options?: any): any;
  export function readlinkSync(path: any, options?: any): string;
  export function readSync(fd: number, buffer: Uint8Array, offset: number, length: number, position: number | null): number;
  export const realpathSync: ((path: any) => string) & { native(path: any): string };
  export function renameSync(oldPath: any, newPath: any): void;
  export function rmdirSync(path: any, options?: Record<string, unknown>): void;
  export function rmSync(path: any, options?: Record<string, unknown>): void;
  export function statSync(path: any, options?: Record<string, unknown>): any;
  export function unlinkSync(path: any): void;
  export function writeFileSync(path: any, data: any, options?: Record<string, unknown> | string): void;
  export function writeSync(fd: number, data: any): number;
}

declare module "node:module" {
  export function createRequire(filename: string | URL): {
    (id: string): any;
    resolve(id: string): string;
  };
}

declare module "node:os" {
  export function homedir(): string;
  export function tmpdir(): string;
  export default { homedir, tmpdir };
}

declare module "node:path" {
  export const sep: string;
  export const posix: any;
  export function basename(p: string, suffix?: string): string;
  export function dirname(p: string): string;
  export function extname(p: string): string;
  export function isAbsolute(p: string): boolean;
  export function join(...paths: string[]): string;
  export function normalize(p: string): string;
  export function parse(p: string): { root: string; dir: string; base: string; ext: string; name: string };
  export function relative(from: string, to: string): string;
  export function resolve(...paths: string[]): string;
  const pathDefault: {
    sep: string;
    posix: any;
    basename: typeof basename;
    dirname: typeof dirname;
    extname: typeof extname;
    isAbsolute: typeof isAbsolute;
    join: typeof join;
    normalize: typeof normalize;
    parse: typeof parse;
    relative: typeof relative;
    resolve: typeof resolve;
  };
  export default pathDefault;
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string;
  export function pathToFileURL(path: string): URL;
}

declare module "node:zlib" {
  export function deflateRawSync(buf: Uint8Array, options?: Record<string, unknown>): any;
  export function inflateRawSync(buf: Uint8Array, options?: Record<string, unknown>): any;
}
