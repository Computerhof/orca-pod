// The Pod as an editor tab. Orca opens it for a `.pod` file; the file is only the tab's handle,
// its content is never read or written.
import { startPod } from './app'

void startPod(document.body)
