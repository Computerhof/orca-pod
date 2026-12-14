// Starts the tidy-up agent. Orca's plugin interface starts agents only as terminals and without
// a model, so this goes through Orca's own command line, which can do both. The worker only
// knows the `Launcher` type: another way to start an agent is another function.
import { execFile } from 'node:child_process'
import { access } from 'node:fs/promises'
import { delimiter, join } from 'node:path'
import { launchArgs, type LaunchRequest } from './core/launch'

export type Launcher = (request: LaunchRequest) => Promise<void>

/** Orca's command line: where Orca says it is, else the launcher found on the PATH. On Windows
 *  it must be the `.exe`: the `.cmd` beside it goes through cmd.exe, which reparses arguments. */
async function findCli(): Promise<string> {
  const named = process.env.ORCA_CLI_COMMAND
  if (named && !named.toLowerCase().endsWith('.cmd')) {
    return named
  }
  const windows = process.platform === 'win32'
  const names = windows ? ['orca.exe'] : process.platform === 'linux' ? ['orca-ide', 'orca'] : ['orca']
  const folders = (process.env.PATH ?? process.env.Path ?? '').split(delimiter).filter(Boolean)
  for (const name of names) {
    for (const folder of folders) {
      // GNOME's screen reader is called `orca` too; on Linux only Orca's own folder counts.
      if (!windows && name === 'orca' && process.platform === 'linux' && !/orca/i.test(folder)) {
        continue
      }
      const candidate = join(folder, name)
      try {
        await access(candidate)
        return candidate
      } catch {
        // Not here; try the next folder.
      }
    }
  }
  throw new Error('Orca command line not found on the PATH')
}

export const cliLauncher: Launcher = async (request) => {
  const cli = await findCli()
  await new Promise<void>((resolve, reject) => {
    // No shell: the prompt is passed as one argument, exactly as written.
    execFile(
      cli,
      launchArgs(request),
      { timeout: 60_000, windowsHide: true, maxBuffer: 1_000_000 },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(`${error.message} ${stderr || stdout}`.trim().slice(0, 600)))
        } else {
          resolve()
        }
      }
    )
  })
}
