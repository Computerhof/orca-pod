// The Pod as an editor tab. Orca opens it for a `.pod` file; the file is only the tab's handle,
// its content is never read or written.
import { startPod } from './app'

// The tab shows the pod, not the file. Orca still waits for an editor to take its document,
// so it is asked for once and left alone.
void orca.document?.get().catch(() => undefined)
void startPod(document.body)
