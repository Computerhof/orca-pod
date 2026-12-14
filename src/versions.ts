// Which version of an agent's program is installed right now. The cleaner fish compares it
// with the version a session started under: a session older than the installed program still
// runs the old one and wants a restart. The worker only knows the `VersionProbe` type.
import { execFile } from 'node:child_process'
import { parseVersion } from './core/cleaner'
import { onPath } from './which'

/** The installed version of the program behind an agent kind, or null when it cannot be told
 *  (an agent this table does not know, a program that is not on the PATH). */
export type VersionProbe = (kind: string) => Promise<string | null>

/** Agent kinds whose program answers `--version`, and what the program is called. */
const PROGRAMS: Readonly<Record<string, string>> = {
  claude: 'claude',
  codex: 'codex',
  gemini: 'gemini',
  opencode: 'opencode',
  'qwen-code': 'qwen',
  copilot: 'copilot'
}

export const nodeVersions: VersionProbe = async (kind) => {
  const program = PROGRAMS[kind.toLowerCase()]
  if (!program) {
    return null
  }
  const windows = process.platform === 'win32'
  // A real executable only: a `.cmd` shim would need a shell, and this starts none.
  const path = await onPath(windows ? [`${program}.exe`] : [program])
  if (!path) {
    return null
  }
  return new Promise((resolve) => {
    execFile(
      path,
      ['--version'],
      { timeout: 10_000, windowsHide: true, maxBuffer: 100_000 },
      (error, stdout) => resolve(error ? null : parseVersion(stdout))
    )
  })
}
