// How the cleaner fish starts its tidy-up agent: with which model, and where. Pure: no Orca
// API, no DOM.

/** Tidying up needs no flagship model. For the agents whose CLI has a stable name for its
 *  mid-size model, "auto" picks that; for every other agent it leaves the agent's own default
 *  alone, since a model id that agent does not know would stop it from starting. */
const MID_SIZE: Readonly<Record<string, string>> = { claude: 'sonnet' }

/** The model to start `agent` with, or null for the agent's own default. `setting` is what the
 *  person chose: "auto", empty, or a model id of their agent. Anything that is not plainly a
 *  model id is refused, because it ends up on a command line. */
export function modelFor(agent: string, setting: unknown): string | null {
  const wanted = typeof setting === 'string' ? setting.trim() : ''
  if (wanted === '' || wanted.toLowerCase() === 'auto') {
    return MID_SIZE[agent.toLowerCase()] ?? null
  }
  if (wanted.toLowerCase() === 'default') {
    return null
  }
  return /^[A-Za-z0-9][A-Za-z0-9._:/@[\]-]{0,79}$/.test(wanted) ? wanted : null
}

/** The agent's command line with `--model`, replacing one that is already there. */
export function withModel(command: string, model: string | null): string {
  if (!model) {
    return command
  }
  const given = /(^|\s)--model(=|\s+)\S+/
  return given.test(command)
    ? command.replace(given, `$1--model ${model}`)
    : `${command} --model ${model}`
}

export type Place = { id: string; kind: string; name: string }

/** Where the tidy-up agent runs. The machine is its subject, not a project, so it should not
 *  land in whatever the person is working on: the workspace they named, else a plain folder
 *  workspace, else (there is nothing better) the focused one, else any. */
export function placeFor(
  workspaces: readonly Place[],
  setting: unknown,
  focused: string | null
): string | null {
  const wanted = typeof setting === 'string' ? setting.trim().toLowerCase() : ''
  if (wanted) {
    const named = workspaces.find(
      (workspace) => workspace.name.toLowerCase() === wanted || workspace.id === wanted
    )
    if (named) {
      return named.id
    }
  }
  const folder = workspaces.find((workspace) => workspace.kind === 'folder')
  return folder?.id ?? focused ?? workspaces[0]?.id ?? null
}
