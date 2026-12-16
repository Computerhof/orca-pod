# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow
[SemVer](https://semver.org/).

## [Unreleased]

## [0.7.0] - 2026-12-16

### Added

- Scenery: a new setting puts the pod into the open ocean (as before), a coral reef or a polar
  sea with floes and an iceberg.
- Seasons and marked days: snow in winter (and always over the polar sea), a dressed-up boat
  at Christmas, fireworks at the turn of the year. A shoal in the distance grows with the
  number of orcas that hunt, and a sea turtle joins the guests.
- Feats: six small achievements (a night shift, a green wave of ten turns without a failure,
  a full house ...). Each one earned lies on the seabed as a shell and is named in the cleaner
  fish's list.
- A week in review: seven small bars in the cleaner fish's list show how much ended each day.
- One project per tab: a Pod tab can show a single project's agents; the `.pod` file
  remembers which.
- French, Spanish and Italian, besides English and German.
- Four extras, each off until you switch it on, because each needs access the Pod otherwise
  does without:
  - "Token appetite" reads the list of your agent sessions: orcas grow round with the tokens
    they used, the daily report adds today's tokens, and a session that was cut short in the
    middle of its work can be resumed from the cleaner fish's list.
  - "Automations in the tank" reads your automations: the next ones to run are small fish
    with a clock.
  - "Read terminals" reads the newest lines of an agent's terminal: thoughts that fit what
    the agent does, and a note when its program asks for an update.
  - "Weekly tidy-up" creates an Orca automation that reports every Monday which workspaces
    could go; switching it off deletes the automation.

### Changed

- The Pod now asks for four more kinds of access (`history:read`, `automation:read`,
  `automation:write`, `terminal:read`), so Orca asks you to approve it again. None of them is
  used unless you switch on the extra that needs it. The README's "Access" table says what
  each is for.

## [0.6.0] - 2026-12-16

### Added

- The cleaner fish restarts more agents on a click: Codex, Gemini CLI, Qwen Code and GitHub
  Copilot CLI, besides Claude Code. Their quit commands come from each program's own
  documentation or source; only Claude Code's has been tried.
- A daily report in the cleaner fish's list: how many turns ended, how many failed and how
  often an agent asked for you today.
- Thoughts that fit the hour: in the morning, in the evening and at night the orcas now and
  again remark on it. They follow the tank's own sunrise and sunset, and stop with "Time of day".

### Fixed

- "Workspaces nobody uses" no longer names a project's own folder (its main checkout), which
  can never be removed.

## [0.5.1] - 2026-12-16

### Changed

- Light theme: a blue day sky and a stronger sun, so the sun shows, and a night that is dark instead of grey.

## [0.5.0] - 2026-12-16

### Added

- The tank's days follow the seasons: long in summer, short in winter. A new setting
  "Time of day: latitude" (48 by default) says how far north or south you live; sunrise and
  sunset are worked out from it and the date, without a location service or the network.
- An icon, a cover and screenshots for Orca's plugin page.

### Changed

- New `CONTRIBUTING.md`; the README names the languages the Pod speaks; `.gitignore` in English.

## [0.4.0] - 2026-12-14

### Added

- Time of day: the tank follows your clock, with a sun that crosses the sky, warm light at
  dawn and dusk, and moon and stars at night. The sky is repainted every quarter of an hour,
  nothing more. New setting "Time of day".
- Kelp sways in the current; a wide tank grows more of it.
- By day a dark theme's sky turns blue.

### Changed

- The plugin is now called Pod (id `pod`); "Funroller" was a working name. The command is
  `pod.sidebar.toggle`, and the cleaner fish looks for a folder workspace named "Pod" where it
  looked for "Funroller". An installed "Funroller" does not update to it: install Pod and
  remove the old one.
- MIT license.
- Needs Orca 1.4.259 or newer (the restart uses calls that came with it).
- README: how to install, pictures of the demo pod, and all the worker does outside Orca's
  plugin interface.

### Fixed

- A second click on "Tidy-up bot" started a second bot.

## [0.3.0] - 2026-12-14

### Added

- The cleaner fish: it points out agents that have waited for you for over an hour, work but
  gave no sign of life for 45 minutes, or finished over a day ago. Click it for the list, with
  a way to each agent. New setting "Cleaner fish" to send it away.
- The cleaner fish watches the machine too: short of memory or disk space, it says so and
  offers a tidy-up bot, an agent that looks into it and proposes what can go. The bot starts
  as a chat through Orca's command line, with a mid-size model (Claude: `sonnet`) and in a
  folder workspace named after the fish if there is one. Settings for the memory threshold,
  the agent, the model and the workspace.
- The cleaner fish notices updates: an agent at rest whose program was updated since its
  session began still runs the old version and is named for a restart. For Claude Code the
  fish restarts it on a click: it ends the program and takes the session up again in a new
  terminal. New capabilities `terminal:send` and `agent:launch`, used only for that click.
- The cleaner fish names workspaces nobody has touched for over 30 days, in one note, and
  offers a tidy-up bot that checks which of them can go.
- Subagents: a calf at the side of an orca whose subagents work on after it finished.
- Families: the agents of one workspace keep together, side by side at rest and on one side
  of the tank when they hunt.
- A card over an orca: rest the pointer on it and see its name, workspace, maker, state and how
  long it has been in it. The pointer turns into a hand over an orca.

## [0.2.0] - 2026-12-01

### Added

- Setting "Thoughts and guests": switches thought bubbles, remarks and visitors off.

### Fixed

- The editor tab never took its document, which Orca reports as an editor that does not answer.

## [0.1.0] - 2026-12-01

### Added

- Plugin skeleton: manifest with a sidebar panel, an editor tab for `.pod` files, a status bar
  item and settings (`showNames`, `motion`, `demo`).
- Worker that lists the agents of every workspace, follows status changes and keeps the status
  bar current ("1 waiting for you · 4 hunting", amber when an agent needs you).
- Core logic with tests: pod reducer and summary, identity (a stable look per agent), behavior
  (state to zone, pose and entrance), vendor (agent kind to maker and colour), demo pod.
- The tank: a canvas view shared by the panel and the tab, in German and English. Orcas hunt a
  school of fish while working, nudge the glass with a "?" when blocked, doze at the surface
  while waiting, breach on success, sink to the floor on failure and shake off a cancellation.
  Each has its own dorsal fin, saddle patch and eye patch; the saddle patch carries the
  vendor's colour. Dark and light palettes; a still tank with motion off.
- An agent that needs you cannot be missed: the orca darts to the glass, jumps, knocks (rings
  spread from the glass) and keeps jumping until you come. Optional desktop notification
  (setting `notify`, off by default; capability `notifications:show`).
- Living bodies: a tail beat runs through the rear half of every orca and grows with its
  speed, turns are swum instead of flipped, the nose follows the path up and down.
- An orca's own moves instead of stock ones (`render/moves.ts`): a breach that winds up, clears
  the water and slams down flat with foam; a spyhop (upright, head out, looking for you) for
  an agent that needs you; resting orcas lie at the surface with the fin out, blow, and now
  and then slap the water with their flukes. A click sets an orca off. A crab lives on the
  seabed.
- Thoughts: now and then an orca thinks out loud in a small bubble, in German or English,
  fitting its mood ("Just one more fish …", "HELLO?!", "Done. Applause?"). The lines know
  nothing about the agent's task; the Pod reads no terminal text.
- The pod reacts to itself: resting orcas turn to watch a breach and one comments on it
  ("Show-off."); a sinking orca gets sympathy.
- Rare guests, one at a time: a boat crossing the surface, a seal on an ice floe (a resting
  orca stands up to look at it: "Snack?") and a jellyfish rising through the water.
- Signs of life: Orca repeats a working agent's status as it goes; each repeat makes its orca
  snap a fish from its school, so you can see whether the agent is at it. Passed on only
  while a view watches (`pod.watch` lease), at most once per agent every three seconds.
- Orcas that finished more than 30 minutes ago move into the distance, small and faint, so
  the active ones have the room.
- Frugal by design: the worker holds no timers, lists a single workspace where that is enough,
  spaces listings out and stays silent unless something visible changed; a hidden view neither
  draws nor ticks.

### Fixed

- Sessions Orca runs by itself (bots, dispatched chats) were missing: they have no terminal,
  and the Pod skipped every workspace without one. They are helpers now: calves, smaller and
  quicker, tagged "helper", with lines of their own. A helper is in the pod only while it works
  and leaves when it is done. Measured with Orca 1.4.284.
- Clicking an orca took you nowhere. A click on an orca that needs you, or a double click on
  any orca, now shows its workspace and focuses its terminal (`terminal.focus`, host API 1.7).
  This needs the new capability `workspace:write`, so Orca asks for approval again.
- The tank stood still for good when Orca's panel frame reported `prefers-reduced-motion`,
  which it did on a system that asks for no such thing (seen with Orca 1.4.277). The Motion
  setting alone decides now; choose Off or Calm there for less movement.
- The tank ran at 30 frames a second whenever an agent worked: a hunter's figure of eight
  counted as a long journey. Travel is now measured against where the orca is headed, which
  brings a working pod back to about 11 frames a second (measured over three minutes).
- A frame that fails no longer ends the animation. A visible view tells the worker once a
  minute how it fares; a view that stands still or whose drawing failed is written to the plugin
  log, and `orca plugin dev request . pod.health` shows the last report.
- The Pod could stay frozen after Orca refused a listing once (Orca restarting or updating, the
  plugin's approval in flux): nothing asked again. The worker now retries after 30 seconds, then
  ever more rarely up to every 10 minutes, and a view whose first request fails keeps the tank
  and asks again instead of showing an error for good.
- A question from the agent was drawn as dozing. Orca reports an open question as `waiting`
  (measured with Claude Code in Orca 1.4.272), which the Pod took for idling; `waiting` and
  `blocked` now both mean "needs you" in the tank, the summary and the status bar.
- A turn that ends without a named outcome now earns the breach too; before, only an explicit
  `success` did, which Orca rarely reports.
- The worker ignored that Orca repeats an unchanged status many times per turn and that a
  pane keeps `working` while only a subagent is; repeats now cost nothing and the main
  agent's clock and outcome count only when it agrees with the pane.
