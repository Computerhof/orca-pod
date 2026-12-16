# Pod

An [Orca](https://github.com/stablyai/orca) plugin that makes watching agents work less dull:
every running agent is an orca in an aquarium. They hunt while the agent works,
snap a fish whenever the agent shows a sign of life, dart to the glass, knock and stand up to
look for you when it needs you, breach when it finishes and sink to the floor when it fails.
They think out loud now and then, watch each other jump, and get the odd visitor: a boat, a
seal on an ice floe, a jellyfish. Orcas that finished long ago drift small in the distance. The saddle patch shows who made the agent.

![The Pod in an editor tab, with the demo pod](media/cover.png)

> Status: `0.7.0`, an early version. It needs Orca 1.4.259 or newer and is tested on
> Windows; macOS and Linux are untested.

## Install

Pod is not in a catalog yet. Install it from this repository:

```sh
orca plugin install Computerhof/orca-pod
```

Orca then lists what the plugin may do and prints the command that approves it; the table
under [Access it asks for](#access-it-asks-for) says why it asks for each. To look first
without any agents running, switch on **Demo pod** in the plugin's settings.

## Where the Pod shows up

| Place | What you get |
|---|---|
| Status bar | Always there: "1 waiting for you · 4 hunting", amber when an agent needs you |
| Editor tab | The tank in landscape. Create one with **+ → Pod** (a `.pod` file is the tab's handle) |
| Right sidebar | The same tank in portrait, next to your terminal |

<img src="media/pod-sidebar.png" alt="The Pod in the right sidebar" width="300">

A click on the status bar entry shows or hides the sidebar.

## Settings

| Setting | Default | What it does |
|---|---|---|
| Show name tags | on | A tag with the agent's name under each orca |
| Motion | Full | Full, Calm or Off |
| Time of day | on | The tank follows your clock: sun, warm light at dawn and dusk, moon and stars at night |
| Time of day: latitude | 48 | How far north (with a minus: south) you live, in degrees; it sets how long the tank's days are through the year. It is used for nothing else and sent nowhere |
| Scenery | Ocean | Where the pod lives: the open ocean, a coral reef or a polar sea |
| Thoughts and guests | on | Thought bubbles and the odd visitor; switch off for a quieter tank |
| Cleaner fish | on | The small fish that points out what needs tidying; switch off to send it away |
| Cleaner fish: memory warning | 5 | Below which share of free memory the fish warns, in percent |
| Cleaner fish: tidy-up agent | `claude` | Which agent the fish starts when you ask it to tidy up |
| Cleaner fish: tidy-up model | `auto` | `auto`, `default` or a model id of that agent |
| Cleaner fish: tidy-up workspace | empty | Where the tidy-up agent runs; empty picks a folder workspace |
| Notify me | off | A desktop notification when an agent needs you (off by default) |
| Demo pod | off | Made-up orcas instead of your real agents |
| Extra: token appetite | off | Reads the list of your agent sessions; see [Extras](#extras) |
| Extra: automations in the tank | off | Reads your automations; see [Extras](#extras) |
| Extra: read terminals | off | Reads the newest lines of agent terminals; see [Extras](#extras) |
| Extra: weekly tidy-up | off | Creates one Orca automation; see [Extras](#extras) |

## Languages

The Pod speaks **English**, **German**, **French**, **Spanish** and **Italian**. It follows
Orca's language: the same language when Orca runs in one of these, English for every other
language. That covers the tank, the cards, the cleaner fish, the status bar and the task the
tidy-up bot is given. The names and descriptions of the
settings are English only.

Another language is a small change; [CONTRIBUTING.md](CONTRIBUTING.md) says how.

## The tank

The scenery is a setting: the open ocean, a coral reef with corals and a starfish, or a polar
sea with floes and an iceberg. While "Time of day" is on the tank also knows the calendar: it
snows in winter (over the polar sea all year), the boat's crew dresses up at Christmas, and at
the turn of the year rockets go up once it is dark.

A shoal swims in the distance; the more orcas hunt, the more fish it has. Now and then a guest
passes through: a boat, a seal on a floe, a jellyfish, a sea turtle.

Each feat the pod earns lies on the seabed as a shell, and the cleaner fish's list names them:

| Feat | Earned when |
|---|---|
| Night shift | A turn ended between 11 pm and 4 am |
| Early whale | A turn ended between 4 and 7 in the morning |
| Green wave | Ten turns in a row ended without a failure |
| Big catch | 25 turns ended in one day |
| Full house | Five orcas hunted at once |
| Whole week | Something got done on seven days in a row |

## One project per tab

A Pod tab shows every agent, like the sidebar. With agents of more than one project a small
chooser at the top of the tab narrows it to one project; the `.pod` file remembers the choice
(`{"project": "name"}`), so you can keep one tab per project. The sidebar always shows all.

## Families

Agents of one workspace are a family and keep loosely together: side by side when they rest,
on the same side of the tank when they hunt.

## The cleaner fish

A small blue fish looks after the pod. Most of the time it does its rounds near the seabed.
When it finds something it swims to that orca and carries an amber mark with a number:

| It finds | When |
|---|---|
| An agent that waits for you | A question open for more than an hour |
| An agent that may hang | Working, but no sign of life for 45 minutes |
| An agent that runs an old program | Its program (Claude Code, Codex, ...) was updated since its session began; named once the agent is at rest |
| An agent left lying around | Finished more than a day ago, its terminal still open |
| Workspaces nobody uses | Git worktrees without a terminal, untouched for over 30 days; one note for all of them, with a tidy-up bot that checks which can go. A project's own folder (its main checkout) is never named: it cannot be removed |
| A machine short of memory | Less than 5 % of the memory free (a setting) |
| A machine short of disk space | Less than 5 % or less than 10 GB free where your home folder is |

Click the fish for the list. "Go" takes you to the agent, "Done" waves the note away until
that agent changes state (for the machine: until the next day).

Below the notes the list says how the day went so far: "Today: 12 done · 1 failed · 3
questions". The worker counts this from the status changes Orca reports while it runs, so a
change it did not see (Orca closed, the plugin off) is not in it. The count starts over at
midnight. Seven small bars show the last seven days, today last, failures in red.

To notice updates the worker asks the installed agent programs for their version
(`claude --version` and the like), at most every half hour and only while a Pod view is open,
and remembers under which version each session began. It reads no terminal for this.

For some agents the fish offers "Restart": it goes to the agent's terminal, types the
program's quit command, waits until Orca no longer lists the agent, and takes the session up
again in a new terminal. If the agent does not end, nothing more happens.

| Agent | Quit command | Tried |
|---|---|---|
| Claude Code | `/exit` | yes, on Windows |
| Codex | `/quit` | no, taken from its source |
| Gemini CLI | `/quit` | no, taken from its documentation |
| Qwen Code | `/quit` | no, taken from its documentation |
| GitHub Copilot CLI | `/exit` | no, taken from its documentation |

Other agents get "Go" only, until someone adds how to end them (`QUIT` in
`src/core/cleaner.ts`). A report on how the untried ones behave is welcome.

For the machine the fish offers a "Tidy-up bot": an agent asked to find out what uses the
memory or the space and to propose what can go. It is told to delete or end nothing without
your consent. It starts as a chat, not as a terminal, so nothing opens in your project; in the
pod it shows up as a helper. Nothing starts unless you click; the machine is measured only
while a Pod view is open, at most every five minutes.

Four settings say when the fish warns and how the bot starts:

- **Memory warning** (5 by default): warn when less than this percentage of the memory is free.
- **Agent** (`claude` by default): any agent your Orca can start.
- **Model** (`auto` by default): tidying up needs no flagship model. `auto` takes a mid-size
  model where the agent's CLI has a stable name for one (Claude: `sonnet`) and the agent's own
  default otherwise; `default` always takes the agent's default; anything else is passed on as
  the model id, so use one your agent knows.
- **Workspace** (empty by default): the name of the workspace the bot runs in. Left empty it
  takes a folder workspace named "Putzerfisch", "Cleaner fish" or "Pod" if you have one
  (give the fish a home of its own that way), and the workspace you are in otherwise.

Orca's plugin interface starts agents only as terminals and without a model. The Pod's worker
therefore runs Orca's own command line for this one thing: `orca agent launch --surface chat`,
with `--model` where there is one. It needs the `orca` command on the PATH; without it the fish
says the bot could not be started.

## Extras

Four things the Pod can do need access it otherwise does without. Each is a setting, off
until you switch it on. Orca has no optional access, so it asks you to approve all of it when
you install or update the Pod; while a setting is off, the Pod makes none of the calls behind
it. A test holds it to that.

| Extra | Reads or changes | What you get |
|---|---|---|
| Token appetite | The list of your agent sessions on this computer: agent, workspace, times, message and token counts. Never a conversation | An orca grows round with the tokens its session used (its card says how many), the daily report adds the tokens of the sessions touched today, and a session that vanished in the middle of its work can be resumed from the cleaner fish's list |
| Automations in the tank | Your automations: name and next run | The next five to run are small fish with a clock near the seabed; one that runs within a quarter of an hour comes up, and the cleaner fish's list says when each is due |
| Read terminals | The newest 30 lines of an agent's terminal, at most one terminal every ten seconds and only while a Pod view is open | Thoughts that fit what the agent does ("Tests red, mood too"), and a note when a resting agent's program asks for an update. The worker turns the lines into one word (tests red, tests green, error, commit, install, build, search) and drops them; no text leaves the worker, and nothing is stored |
| Weekly tidy-up | Creates one Orca automation, "Pod: weekly tidy-up" | Every Monday at nine the cleaner fish's agent reports which workspaces could go and how much disk space is left. It is told to remove nothing. Switching the setting off deletes the automation |

The session history is asked for at most every five minutes, and only when a Pod view asks the
cleaner fish. "Vanished in the middle of its work" means: the agent was working and its
terminal is gone, and the history says the session is not running anywhere. Whether it crashed
or you closed it yourself the Pod cannot tell.

## Subagents

Orca tells a plugin little about subagents: only that a terminal still works although its
agent has finished its turn. While that is so, a calf keeps at that orca's side, and its card
says "subagents still at work". How many there are, and subagents that run while the agent
itself works, Orca does not tell.

## Helpers

A session Orca runs by itself, without a terminal (a bot, a dispatched chat), is a helper: a
calf, smaller than the others, always in a hurry and tagged "helper". It is in the pod only
while it has something to do and swims off when it is done.

## Clicking an orca

| Orca | Click | Double click |
|---|---|---|
| Needs you (at the glass) | Goes to its agent: Orca shows the workspace and focuses the terminal | The same |
| Any other | It jumps, stands up or shakes itself | Goes to its agent |

A helper has no terminal: going to it shows its workspace.

Rest the pointer on an orca and a card says who it is: name, workspace, who made it, what it
is doing and for how long.

## Access it asks for

| Capability | Why |
|---|---|
| `agent:read` | List agents and hear status changes |
| `workspace:read` | List all workspaces and projects and hear workspaces open and close |
| `workspace:write` | Only to focus the terminal of an orca you click; it opens, renames and runs nothing else |
| `terminal:send` | Only when you click "Restart" on the cleaner fish: it types the program's quit command into that one terminal |
| `agent:launch` | Only for that same click, and for "Resume" on a session that was cut short: it takes the session up again in a new terminal |
| `history:read` | Only with the extra "Token appetite": the list of your agent sessions |
| `automation:read` | Only with the extra "Automations in the tank": names and next runs |
| `automation:write` | Only with the extra "Weekly tidy-up": creates its one automation and deletes it again |
| `terminal:read` | Only with the extra "Read terminals": the newest lines of an agent's terminal |
| `storage:own` | Remember the status bar language, the cleaner fish's notes you waved away, the program version each session began under, the last seven days' counts, the feats, and sessions that were cut short |
| `settings:own` | Its own settings |
| `notifications:show` | Only for the optional "Notify me" setting, which is off by default |

It runs a worker (`trusted-worker`) because the status bar and the all-workspaces view need
one. A worker is a program of its own with your user account's rights, so here is all it does
outside Orca's plugin interface, and only for the cleaner fish:

- it reads how much memory and disk space is free,
- it asks the installed agent programs for their version (`claude --version` and the like),
- on your click it runs `orca agent launch` to start the tidy-up bot.

It makes no network requests and reads no terminal text. With the cleaner fish switched off
none of the three happens.

## Develop

```sh
orca plugin types .        # write typings into .orca/types
orca plugin validate .     # check the manifest
orca plugin test .         # run the tests
orca plugin check .        # validate and statically check the views
npx -p typescript tsc -p . # type-check
orca plugin dev watch . --json   # load into Orca and reload on save (asks for approval once)
```

The core (`src/core/`, `src/i18n.ts`) is pure logic without the Orca API or the DOM. The worker
(`src/worker.ts`) is the only code that asks Orca about agents; the views (`src/app.ts`,
`src/render/`) only draw what it reports.

It is a toy, so it is built to cost next to nothing: the worker holds no timers and only
reacts to Orca's events, everything in the tank is painted once into a bitmap and then only
copied, the frame rate follows what is happening (30 for a breach, 12 for ambient swimming,
none when nothing moves), and a hidden view does nothing at all.

Versioning follows SemVer; changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Contributing

Bug reports, ideas and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
