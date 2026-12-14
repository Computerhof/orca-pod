// The few pieces of Node the worker uses, declared here so the project needs no Node typings.
declare module 'node:os' {
  export function freemem(): number
  export function totalmem(): number
  export function homedir(): string
}

declare module 'node:fs/promises' {
  export function statfs(path: string): Promise<{ bsize: number; blocks: number; bavail: number }>
  export function access(path: string): Promise<void>
}

declare module 'node:path' {
  export function join(...parts: string[]): string
  export const delimiter: string
}

declare module 'node:child_process' {
  export function execFile(
    file: string,
    args: readonly string[],
    options: { timeout?: number; windowsHide?: boolean; maxBuffer?: number },
    callback: (error: Error | null, stdout: string, stderr: string) => void
  ): unknown
}

declare const process: {
  readonly platform: string
  readonly env: Readonly<Record<string, string | undefined>>
}
