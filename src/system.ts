// How the machine is doing: free memory and free disk space. The worker reads it through a
// probe, so another source (a remote host, a test) is another function, nothing else changes.
import { statfs } from 'node:fs/promises'
import { freemem, homedir, totalmem } from 'node:os'
import type { SystemSample } from './core/cleaner'

export type Probe = () => Promise<SystemSample>

/** This machine, as Node sees it; the disk is the one the home folder lives on. */
export const nodeProbe: Probe = async () => {
  const disk = await statfs(homedir())
  return {
    memFree: freemem(),
    memTotal: totalmem(),
    diskFree: disk.bavail * disk.bsize,
    diskTotal: disk.blocks * disk.bsize
  }
}
