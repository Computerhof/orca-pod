// The Pod as an editor tab. Orca opens it for a `.pod` file. The file is the tab's handle and
// holds one thing: which project the tab shows, when it is not all of them.
import { startPod } from './app'

void startPod(document.body, orca.document)
