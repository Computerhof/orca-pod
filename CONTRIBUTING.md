# Contributing

Thanks for wanting to help. Pod is a small toy, and it should stay small, cheap to run and
pleasant to read. Bug reports, ideas and pull requests are all welcome.

## Report a bug or suggest something

Open an issue. For a bug, say what you did, what you saw and what you expected, and add:

- your Orca version (`orca --version`) and your operating system,
- the Pod version (Orca's plugin list shows it),
- what `orca plugin logs <plugin key>` prints, if anything,
- a screenshot when it is about how something looks. Switch on **Demo pod** first if your own
  workspace names should not be in the picture.

For a bigger idea, open an issue before you write code, so nobody builds something that does
not fit.

## Set up

You need Orca 1.4.259 or newer. There is nothing to install: no `package.json`, no
dependencies. Orca compiles the TypeScript itself.

```sh
git clone https://github.com/Computerhof/orca-pod
cd orca-pod
orca plugin types .              # typings for your editor, into .orca/types
orca plugin dev watch . --json   # load into Orca, reload on save (asks for approval once)
```

An installed Pod and your development copy run side by side as two plugins. Disable the
installed one while you work if two tanks confuse you.

## Before you open a pull request

```sh
orca plugin test .           # the tests
npx -p typescript tsc -p .   # type-check
orca plugin check .          # manifest and views
```

All three must pass. Look at what you changed in Orca as well: `orca plugin shot <plugin key>
--panel pod` saves a picture of the panel, and the **Demo pod** setting gives you orcas in every
state without running agents.

## How the code is laid out

| Where | What |
|---|---|
| `src/core/` | Pure logic: what an agent's state means, what the cleaner fish finds, time of day. No Orca API, no DOM, all of it tested |
| `src/i18n.ts`, `src/core/sayings.ts` | Every sentence the Pod says, per language |
| `src/worker.ts` | The only code that asks Orca about agents and workspaces |
| `src/senses.ts`, `src/core/extras.ts` | The extras that need more access (session history, automations, terminal text): each behind its own setting, off by default |
| `src/render/scene.ts` | The sceneries (ocean, reef, polar sea); a new one is a new entry in each table there |
| `src/app.ts`, `src/render/` | The views: they draw what the worker reports |
| `src/system.ts`, `src/versions.ts`, `src/launcher.ts` | The few things done outside Orca's plugin interface, each behind a small interface so tests can replace it |

## What a change should respect

- **It costs next to nothing.** No polling and no standing timers in the worker; it reacts to
  Orca's events. A hidden view does nothing. The frame rate follows what is happening.
- **It asks for little.** A new capability, a hook, a network request or reading terminal text
  needs a very good reason; say so in the issue first. Whatever the worker does outside Orca's
  plugin interface is listed in the README. Anything that needs access beyond the basics is
  an extra: a setting that is off by default, with a test that shows the Pod makes none of its
  calls while it is off.
- **It works for every agent.** Nothing in the core may depend on one vendor. What differs per
  agent sits in a table (`QUIT` in `src/core/cleaner.ts`, the version table in
  `src/versions.ts`, the model table in `src/core/launch.ts`); adding your agent there is a
  welcome small pull request.
- **Logic comes with a test.** Tests sit beside the code as `*.test.ts`.
- **Docs are part of the change.** Behaviour, settings and capabilities are described in the
  README, and every change a person would notice gets a line in `CHANGELOG.md` under
  "Unreleased".

## Add a language

Pod speaks English, German, French, Spanish and Italian. To add one:

1. Add it to `LANGS` in `src/i18n.ts` (`Lang` and `langOf` follow), and add its block to the
   texts there. If the language writes a decimal comma, check `decimalComma`. The type
   checker tells you what is missing.
2. Add its sayings and timed sayings in `src/core/sayings.ts`.
3. Add a case to the tests in `src/i18n.test.ts`.
4. Name it in the README under "Languages".

## Commits and pull requests

- One topic per pull request, and keep it small.
- Commit messages start with `feat:`, `fix:`, `docs:`, `test:`, `refactor:` or `chore:`.
- Versions follow SemVer. The maintainer sets the version and the tag; leave `version` in
  `orca-plugin.json` alone.

By contributing you agree that your contribution is published under the [MIT license](LICENSE).
