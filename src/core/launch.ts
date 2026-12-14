// How the cleaner fish starts its tidy-up agent: with which model, where, and with which
// words to Orca's command line. Pure: no Orca API, no DOM, no Node.

/** Tidying up needs no flagship model. For the agents whose CLI has a stable name for its
 *  mid-size model, "auto" picks that; for every other agent it leaves the agent's own default
 *  alone, since a model id that agent does not know would stop it from starting. */
const MID_SIZE: Readonly<Record<string, string>> = { claude: 'sonnet' }

/** What an agent id or a model id may look like; both end up as command line arguments. */
const PLAIN = /^[A-Za-z0-9][A-Za-z0-9._:/@[\]-]{0,79}$/

/** The agent to start, or null when the setting is not plainly an agent id. */
export function agentFor(setting: unknown): string | null {
  const wanted = typeof setting === 'string' && setting.trim() ? setting.trim() : 'claude'
  return PLAIN.test(wanted) ? wanted : null
}

/** The model to start `agent` with, or null for the agent's own default. `setting` is what the
 *  person chose: "auto", empty, "default", or a model id of their agent. */
export function modelFor(agent: string, setting: unknown): string | null {
  const wanted = typeof setting === 'string' ? setting.trim() : ''
  if (wanted === '' || wanted.toLowerCase() === 'auto') {
    return MID_SIZE[agent.toLowerCase()] ?? null
  }
  if (wanted.toLowerCase() === 'default') {
    return null
  }
  return PLAIN.test(wanted) ? wanted : null
}

export type Place = { id: string; kind: string; name: string; path?: string }

/** A folder workspace with one of these names is the fish's own home. */
const HOMES = ['putzerfisch', 'cleaner fish', 'cleaner', 'funroller']

/** Where the tidy-up agent runs. The machine is its subject, not a project: the workspace the
 *  person named, else a folder workspace named after the fish, else (there is nothing better)
 *  the focused one, else any. */
export function placeFor(
  workspaces: readonly Place[],
  setting: unknown,
  focused: string | null
): Place | null {
  const wanted = typeof setting === 'string' ? setting.trim().toLowerCase() : ''
  const named = wanted
    ? workspaces.find((w) => w.name.toLowerCase() === wanted || w.id === wanted)
    : undefined
  const home = workspaces.find(
    (w) => w.kind === 'folder' && HOMES.includes(w.name.trim().toLowerCase())
  )
  return named ?? home ?? workspaces.find((w) => w.id === focused) ?? workspaces[0] ?? null
}

export type LaunchRequest = { agent: string; model: string | null; place: Place; prompt: string }

/** How Orca's command line names a workspace. */
export function selectorFor(place: Place): string {
  if (place.kind === 'folder' && place.id.startsWith('folder:')) {
    return place.id
  }
  return place.path ? `path:${place.path}` : `id:${place.id}`
}

/** The arguments of `orca agent launch` for one tidy-up agent: a chat, not a terminal, so it
 *  opens nothing in anyone's project, and with the model named where there is one. */
export function launchArgs(request: LaunchRequest): string[] {
  return [
    'agent',
    'launch',
    '--agent',
    request.agent,
    '--surface',
    'chat',
    ...(request.model ? ['--model', request.model] : []),
    '--worktree',
    selectorFor(request.place),
    '--prompt',
    // One line: a command line argument must not carry line breaks.
    request.prompt.replace(/\s+/g, ' ').trim(),
    '--json'
  ]
}
