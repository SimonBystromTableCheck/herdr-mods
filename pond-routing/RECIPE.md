# Routing

The Routing window for [agent-chat](../agent-chat/)'s routed briefs. When you send a message with `#tags`
(`#research`, `#review`, `#fix`…), agent-chat turns it into a brief that hands stages to cheaper subagents and records
the send. This window shows how that went: whether the lead loaded the `/route` skill, dispatched the planned roles on the
planned models and got their reports back (a **hit**), or missed. It also edits your tags and can ask Claude to tune them.
This item also ships the lead's `/route` Claude Code skill.

**Install:** tell your Herdr agent "Install the Herdr mod at
https://github.com/SimonBystromTableCheck/herdr-mods/tree/main/pond-routing". What the agent does:

1. Copy `mods/pond-routing/` into `~/.config/herdr-app/mods/` and run
   `herdr-app check ~/.config/herdr-app/mods/pond-routing`.
2. Copy `skills/route/` into `~/.claude/skills/route/` (`$CLAUDE_CONFIG_DIR/skills/route/` when that is set; ask first if
   one exists). `install.sh` does both, and updates (`UPDATE.md`) refresh the skill with the mod.
3. Needs [agent-chat](../agent-chat/) (it reads agent-chat's `model/route_telemetry.py` and the
   `route-tags.json` agent-chat writes) and `python3`. Optional: [Agent Router](https://github.com/alexandernicholson/agent-router)
   and a gateway profile from [pond-profiles](../pond-profiles/); see agent-chat's recipe, "Routing (optional)", for
   the whole setup.

agent-chat 1.4.0's **Set up routing** wizard installs this item for you (pond-chrome's ⇄ button, or **set up routing…** in the Route popover). Open it with "Routing telemetry" in the command palette, or pond-chrome's Routing button (`mod.open {name: "pond-routing"}`).

**Version:** 1.1.0 (see Changes at the end; also `"version"` in `mod.json`).

## What you see

A dialog 70 % × 80 % of the window, three tabs (`1` `2` `3`, Tab cycles), a range (`[` `]`: 7 / 30 / 90 days) and a
key bar at the bottom (`?` lists every key).

- **Overview:** tiles (routes, hit rate, skill loaded, routed by Agent Router, subagent tokens), verdicts per day,
  a table per tag, the most common miss reasons as chips, and insights (rule-based, plus Claude's review once asked).
  Tags, chips and insights open the matching routes.
- **Routes:** a filterable list; each route's timeline (sent, skill, dispatch, back, done), its subagents with role,
  model, tokens and whether Agent Router ran them, the lead's and the subagents' output, what kept it from a hit, its
  receipt, and **Open chat** (focuses the agent).
- **Tags:** your tags from `route-tags.json`: words that suggest them (with how often each was accepted, dismissed or
  ignored), roles with a count and a model per role (Agent Router's role models, from the active cvm profile's
  catalog), the brief line, On/Off, a new tag, **Try a prompt** (which tags fire and why), and **Tune with Claude**
  (proposals you apply one by one, or "Describe a change…"). **Review & save** shows the diff before writing.

## How it behaves

- Reads `python3 -I mods/agent-chat/model/route_telemetry.py summary --days N` (one JSON; it collects pending routes first):
  every 2 s while a route runs, else on open and `r`.
- Saving tags writes `route-tags.json` with an expected-content guard (a file changed meanwhile is not overwritten), and
  keeps every key and tag it doesn't edit. Role models are written to Claude Code's `settings.json` with
  `route_telemetry.py set-roles` (exact model ids only, atomic).
- Tune with Claude runs `route_telemetry.py coach`: `claude -p` (on the active cvm profile, else the `claude` on PATH)
  with no tools, a JSON schema and a digest of your tags, word outcomes, the last 25 routes and 60 suggestion texts.
  **That digest is sent to Anthropic** (or your gateway). Nothing else leaves the machine.
- Sets shared `routing.seenAt` when opened (pond-chrome's button counts misses since then).
- Esc or `q` closes it (asks first with unsaved tag edits).

## Built from

- `main.js` (dialog, Overview and Routes), `tags.js` (the Tags editor, `serialize()`), `keybar.js`, `icons/*.svg`.
- `skills/route/SKILL.md`: the `/route` skill the lead loads for a routed brief.
- `herdr`: `exec`, `readTextFile`, `writeTextFile`, `appHome`, `home`, `shared`, `setShared`, `run`, `theme`, `props`,
  `closeOverlay`, `window`.
- **Runs:** `python3` (`route_telemetry.py summary | show | coach | roles | set-roles`), `python3 mods/pond-profiles/ctl.py
  catalog <profile>` (optional), and through the coach `claude -p`.
- **Reads outside its folder:** `route-telemetry.sqlite` and `route-tags.json` (in `~/.config/herdr-app`),
  `~/.claude/settings.json` (Agent Router's role models), `~/.cvm/active-profile`. **Writes:** `route-tags.json`,
  `~/.claude/settings.json` (role models only).

## Watch out

- Without agent-chat the window shows "Route telemetry needs the agent-chat mod"; without `route-tags.json` (agent-chat
  writes it on first open) the Tags tab asks you to open the chat once.
- The window's columns follow the measured width of its header (a size handler on the mod's root renders it blank).
- Telemetry is local: `~/.config/herdr-app/route-telemetry.sqlite` holds your briefs' text (first 600 chars) and
  suggestion texts. Delete it to start over; keep it out of any repo.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/pond-routing` passes and "Routing telemetry" opens the dialog.
- After one routed send from agent-chat, Overview counts it and Routes shows its timeline and subagents.
- Saving a tag change rewrites only that tag in `route-tags.json`; a tag the editor can't load is still there.
- `~/.claude/skills/route/SKILL.md` exists and a routed brief's lead loads it ("skill ✓" under the brief).

## Changes

### 1.1.0 (2026-11-30)
- First published version: Overview, Routes, Tags with Tune with Claude, and the `/route` skill.
