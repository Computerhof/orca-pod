// The few pieces of Node the worker uses, declared here so the project needs no Node typings.
declare module 'node:os' {
  export function freemem(): number
  export function totalmem(): number
  export function homedir(): string
}

declare module 'node:fs/promises' {
  export function statfs(path: string): Promise<{ bsize: number; blocks: number; bavail: number }>
}
