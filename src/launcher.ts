// Starts the tidy-up agent. Orca's plugin interface starts agents only as terminals and without
// a model, so this goes through Orca's own command line, which can do both. The worker only
// knows the `Launcher` type: another way to start an agent is another function.
import { execFile } from 'node:child_process'
import { launchArgs, type LaunchRequest } from './core/launch'
import { onPath } from './which'

export type Launcher = (request: LaunchRequest) => Promise<void>

/** Orca's command line: where Orca says it is, else the launcher found on the PATH. On Windows
 *  it must be the `.exe`: the `.cmd` beside it goes through cmd.exe, which reparses arguments. */
async function findCli(): Promise<string> {
  const named = process.env.ORCA_CLI_COMMAND
  if (named && !named.toLowerCase().endsWith('.cmd')) {
    return named
  }
  const linux = process.platform === 'linux'
  const names =
    process.platform === 'win32' ? ['orca.exe'] : linux ? ['orca-ide', 'orca'] : ['orca']
  // GNOME's screen reader is called `orca` too; on Linux only Orca's own folder counts.
  const found = await onPath(names, (folder, name) => !(linux && name === 'orca') || /orca/i.test(folder))
  if (!found) {
    throw new Error('Orca command line not found on the PATH')
  }
  return found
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
