// Finds a program on the PATH, the way a shell would, without starting a shell.
import { access } from 'node:fs/promises'
import { delimiter, join } from 'node:path'

/** The first of `names` found in a PATH folder (`accept` can turn a folder down), or null. */
export async function onPath(
  names: readonly string[],
  accept: (folder: string, name: string) => boolean = () => true
): Promise<string | null> {
  const folders = (process.env.PATH ?? process.env.Path ?? '').split(delimiter).filter(Boolean)
  for (const name of names) {
    for (const folder of folders) {
      if (!accept(folder, name)) {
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
  return null
}
