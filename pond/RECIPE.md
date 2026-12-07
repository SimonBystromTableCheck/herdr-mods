# Pond

Herdr's own `main` window, with a fuller right-hand panel and a few personal swaps. The left
sidebar keeps the spaces list, but its agents list shows animated ducks and Claude's context
use. The tab bar gains Git, Skills, Todos, Servers and GH buttons next to Files, each
opening its own panel on the right: a lazygit-style git panel, Claude skills, Markdown todo
pages, a dev-server runner, the focused branch's GitHub pull request and an Obsidian notes panel. Files is keyboard-driven (vim keys). There is no Changes
button: the Git panel's Files section reviews and stages changes.


**Install:** Point your Herdr agent at this folder: copy `layouts/pond.json` to
`~/.config/herdr-app/layouts/` and every folder in `mods/` (`pond-agents`, `pond-files`, `pond-tabs`,
`git`, `git-conflicts`, `skills`, `todos`, `servers`, `remote-checker`, `pond-profiles`, `workbench`, `notes`, `pond-settings`) to `~/.config/herdr-app/mods/`, renaming any that clash
(and the `mod` names in the layout), run `herdr-app check ~/.config/herdr-app/mods/<name>` on
each, then `herdr-app do layout.switch --name pond`.

**Version:** 1.13.4 (see Changes at the end; also `"version"` in `layouts/pond.json`, and each mod's own in its `mod.json`).

**Update:** from 1.6.0, a "Pond ↑ x.y.z" pill appears in the tab bar when a newer layout is published; click it, confirm, and a new Claude tab updates the layout and offers its mods (following `UPDATE.md`). Or tell your Herdr agent "update my herdr mods" (or "update pond mods"). It follows `UPDATE.md`, installed in the mod folder, which checks this repo's `versions.json` and offers every newer version of the mods and layouts you have from here, with a backup of each. By hand: replace `layouts/pond.json` and each folder in `mods/` with this folder's copies (asking an agent to *install* again adds second copies instead). Sizes and panels you clicked are kept (Herdr keeps them in `layouts/.state/`), and so are the mods' settings and data; edits you made inside `pond.json` or the mod folders are not. From 1.10.0 the layout has no `changes` slot; a gitview you installed for it can be removed (its `gitview*` mod folders).

## What you see

Left to right; no system title bar (macOS traffic lights at 12,16); `canvas` behind
everything; 1px `border` dividers; terminals padded 14x12.

- **Sidebar**, 268px on `chrome` (44–480px, edge not draggable), top to bottom:
  - brand bar, 46px (shipped `workspace-chrome`), drags the window;
  - spaces list (shipped `spaces`) and agents list (`pond-agents`), sharing the height equally,
    each at least 90px. Agents rows are 66px with a 45px pixel duck (or the space's chosen figure set) acting out the status
    and, for Claude Code, a green/yellow/red context bar and the model;
  - footer, 69px (`workspace-chrome` with `footer: true`).
- **Work column**, the rest:
  - tab bar, 42px (`pond-tabs`), drags the window: tab pills, `+` menu, then panel buttons
    Files, Git, Skills, Todos, Servers, GH (26px, 12px text; `selected` when open).
    Servers shows a green (`ansi2`) count of running servers;
  - body row with 8px padding and 8px gap:
    - the active tab's panes as cards: `background`, 1px `border` (`accent` when focused),
      radius 10, 8px apart, framed even when alone, each with the shipped `pane` header (30px, top);
    - the panel, 368px (280–900), hidden until a panel button opens it: a stack showing one of
      `files` (`pond-files`), `git`, `skills`, `todos`, `servers`,
      `remote` (`remote-checker`), `profiles` (`pond-profiles`);
  - status bar, 28px (shipped `workspace-status`).

## How it behaves

- Agent statuses in the agents list: working = duck jabbing a knife + `working` spinner;
  blocked = angry duck (scowling after 1 min) + "Needs you" pill in `blocked`; done = blushing
  duck hopping + `done` dot; idle = blushing duck bobbing + `idle` ring. Tabs in the bar show a
  spinner while working and a 6px `blocked`/`done` dot.
- A panel button runs `layout.select {stack: "panel-body", child}` + `layout.show {id: "panel"}`;
  clicking the open one runs `layout.hide`. The open panel is remembered per space.
- Files, Git, Skills, Todos, Servers and Remote Checker are `focusable`: `pane.go` moves the keyboard
  into them, the border turns accent, a keycap footer lists their keys and `?` shows them all.
- Git: lazygit-style sections and vim keys; writes run in core terminals with a log; conflicts
  and failures can be handed to an agent, and `v` opens a Conflicts pane (`git-conflicts`) beside the
  tab with a lazygit-style chunk picker (see the `git` item's recipe). Skills: `~/.claude/skills` and the repo's
  `.claude/skills`; run one in an agent here or a new tab, edit in nvim, scaffold a new one.
  Todos: pages of `- [ ]` items saved at once as Markdown in `~/.config/herdr-app/todos`.
  Servers: dev servers saved in `~/.config/herdr-app/servers.json`, each run as a core terminal
  labeled `herdr.server`, so they outlive the app. PR (`remote-checker`): the focused branch's
  GitHub pull request (checks, reviewers, comments, diff, commits) through `gh`, every 10s while open.
- Sidebar folding (`layout.toggle sidebar`) and the narrow rail work as in shipped `main`.

## Built from

Clone of shipped `layouts/main.json` (`cloned_from: {name: "main", version: "0.1.13"}`);
keys are reordered but the tree, ids, sizes and look are the shipped ones except:

| Node | Shipped | pond |
|---|---|---|
| `agents` block | `agents` | `pond-agents` (ducks, context bar) |
| `tabs` block | `tabs` | `pond-tabs` (5 extra panel buttons, Servers badge) |
| `files` (stack child) | `files` | `pond-files` (vim keys, keybar, plain-text preview) |
| `changes` (stack child) | `changes` | removed (Git's Files section replaces it) |
| `panel-body` stack | 2 children | `files` only, + `git`, `skills`, `todos`, `servers`, `remote` (`remote-checker`), `profiles` (`pond-profiles`), `workbench`, `notes` blocks |

Tree: `root` row → `sidebar` column [`brand`, `sidebar-lists` column [`spaces`, `agents`],
`sidebar-footer`] + `work` column [`tabs`, `work-body` row [`main` (`tab: active` with the
pane frame), `panel` column [`panel-body` stack, `active: files`]], `status`].

Mods: shipped `workspace-chrome`, `spaces`, `pane`, `workspace-status` (and the `new-menu`,
`files`/`changes` icons `pond-tabs` borrows); this repo's ten in `mods/` (`git-conflicts` belongs with `git`). `pond-agents` and `pond-files` have their own recipes in this repo; `pond-tabs` differs from
shipped `tabs` only by the five buttons (`enabled` always adds `git`, `skills`, `todos`,
`servers`, `remote` to shared `workspace.panels`) and its own `mods/pond-tabs/win-*.svg` paths.
Programs the panels run: `git`, `sh`, `hc`, `nvim` (git and skills), `mv` (todos), `gh` (remote-checker), `python3`, `cvm`, `claude` (pond-profiles; see its recipe).

## Watch out

- Keep the root `"preview": "layouts/pond.svg"` and the file beside the layout: Settings → Look
  lists only layouts that have a preview, so without it Pond is missing from that screen. Herdr
  drops unknown root keys (including `preview` and `version`) when it rewrites the layout file,
  e.g. when a mod folder is docked into it: add them back if a sync says "no version".
- Keep the node ids `sidebar`, `panel`, `panel-body` and the child ids `files`,
  `git`, `skills`, `todos`, `servers`: `pond-tabs` selects stack children by id, the agents rail
  measures `sidebar`, and Files' `q` hides `panel`.
- Renaming mods on a clash: `git` reads `mods/git/config.json` and `mods/git/seq-edit.pl`
  by fixed path, and `pond-tabs` draws `mods/skills/skills.svg`, `mods/todos/todos.svg`; rename
  those paths too. The `leader` mod (separate item) looks for `<mod>.hasKeys` by these names.
- `git/config.json` ships this author's settings: editor `nvim` and a `ctrl-p` custom command
  that prunes local branches whose upstream is gone. Review before using.
- Assumptions: projects live in `~/code` (the Servers add-folder picker; changeable there with Change…), Claude skills in
  `~/.claude/skills`, deleted todo pages go to `~/.Trash` (macOS), `nvim` is installed.
- The context bar needs a Claude Code status line that runs
  `hc label "$HC_TERMINAL_ID" claude.context=<pct> claude.model=<name>`; not included here.
- The panel buttons for Git/Skills/Todos/Servers always show, even if the mods are missing.
- My own copy has a system-stats strip between the lists and the footer, from a third-party mod that
  isn't in this repo: github.com/DarkoKuzmanovic/herdr-mods (`sysstat`, Linux `/proc`; mine is a local
  version with a macOS fallback and a two-row `stacked` prop). It's cut from the published layout. To
  add it, install that mod and put this after the `sidebar-lists` node in `sidebar`:
  `{ "id": "sysstat", "type": "block", "content": { "mod": "sysstat", "props": { "stacked": true } }, "size": { "px": 44 } }`.

## Done when

- Every mod in `mods/` passes `herdr-app check`; `layout.switch --name pond` shows a 268px
  sidebar (brand, spaces, duck agents list, footer), a 42px tab bar and a 28px status bar.
- The tab bar shows Files, Git, Skills, Todos, Servers, GH; each opens a 368px panel on the
  right with that mod, and clicking it again hides the panel.
- A working agent's duck jabs a knife; a blocked one shows "Needs you".
- Starting a server from Servers raises the green count on its button.
- `layout.switch` (`ctrl-shift-l` by default) cycles back to the previous layout.
- Settings → Look lists **Pond** with its preview picture, and picking it shows the same window.

## Changes

### 1.13.4 (2026-12-07)

- Mods: notes 1.2.0 (Outputs tab). Layout file unchanged.

### 1.13.3 (2026-12-03)

- Mods: pond-profiles 1.6.0, pond-settings 1.1.0. Layout file unchanged.

### 1.13.2 (2026-11-27)

- Mods: todos 1.2.2 (wheel scrolling). Layout file unchanged.

### 1.13.1 (2026-11-27)

- Mods: pond-tabs 1.6.1 (clicking a panel button focuses the panel). Layout file unchanged.

### 1.13.0 (2026-11-26)

- New mod: [`pond-settings`](../pond-settings/) 1.0.0. **Install it with this update** (copy `pond-settings/mods/pond-settings/` to `mods/pond-settings/`, then `herdr-app check`): open it from the command palette ("Pond settings") to see every layout and mod you have from here, installed vs latest, update them, and try other layouts from this repo (Available layouts). The layout file itself is unchanged.
- pond-tabs 1.6.0 (an optional hamburger menu for other layouts, pinning for pond-pins; Pond's tab bar looks and works as before), pond-profiles 1.5.0 (usage pins for layouts with pond-usage; gateway model lists as Claude Code sees them). Other mods unchanged: notes 1.0.0, pond-agents 1.4.0, workbench 1.0.0, git 1.5.0, git-conflicts 1.1.3, todos 1.2.0, remote-checker 1.4.1, skills 1.2.0, pond-files 1.1.2; leader 2.2.0.
- Another layout to try: [`pond-tree`](../pond-tree/) 1.0.0, Pond with a machine → space → agent sidebar and a Chat view. Optional; Pond stays as it is.

### 1.12.3 (2026-11-25)

- The layout has a preview (`layouts/pond.svg`), so it shows up in Settings → Look again; Herdr lists only layouts that have one. Mods unchanged: notes 1.0.0, pond-agents 1.4.0, workbench 1.0.0, pond-tabs 1.5.0, git 1.5.0, git-conflicts 1.1.3, todos 1.2.0, remote-checker 1.4.1, skills 1.2.0, pond-files 1.1.2, pond-profiles 1.4.0; leader 2.2.0.

### 1.12.2 (2026-11-24)

- leader 2.1.0 and 2.2.0: `H`/`J`/`K`/`L` resize — the focused pane's border when a pane has focus, a layout node's `px` when a panel does (clamped to its min/max, with a hint when that direction doesn't fit) — a taller popup for the new rows, and an `leader ↑ x.y.z` update pill in its header. git 1.5.0: a failed `--continue` mid-merge shows the failure banner and hands off to an agent while no conflicts are left, and the sections column follows the panel's width. git-conflicts 1.1.3: the Conflicts pane reads 20,000 lines of output (was 400). Other mods unchanged: notes 1.0.0, pond-agents 1.4.0, workbench 1.0.0, pond-tabs 1.5.0, todos 1.2.0, remote-checker 1.4.1, skills 1.2.0, pond-files 1.1.2, pond-profiles 1.4.0.

### 1.12.1 (2026-11-17)

- servers 1.3.0: Open and Edit buttons on each server card (`o`, `e`); Edit changes the name, start command and the address Open goes to. Other mods unchanged: notes 1.0.0, pond-agents 1.4.0, workbench 1.0.0, pond-tabs 1.5.0, git 1.4.0, git-conflicts 1.1.2, todos 1.2.0, remote-checker 1.4.1, skills 1.2.0, pond-files 1.1.2, pond-profiles 1.4.0; leader 2.0.1.

### 1.12.0 (2026-11-17)

- notes 1.0.0 (new): a **Notes** panel on an Obsidian vault (a note per repo and branch with its todos, find, links and backlinks, edit in nvim, `feature-todo` for agents, a setup screen), leader `N`. Restores the layout's `"version"`, which a Herdr rewrite had dropped. Other mods unchanged: pond-agents 1.4.0, workbench 1.0.0, pond-tabs 1.5.0, git 1.4.0, git-conflicts 1.1.2, todos 1.2.0, servers 1.2.0, remote-checker 1.4.1, skills 1.2.0, pond-files 1.1.2, pond-profiles 1.4.0; leader 2.0.1.

### 1.11.2 (2026-11-17)

- pond-agents 1.4.0: in Grouped view, spaces with a working, done or blocked agent come first. Other mods unchanged: workbench 1.0.0, pond-tabs 1.5.0, git 1.4.0, git-conflicts 1.1.2, todos 1.2.0, servers 1.2.0, remote-checker 1.4.1, skills 1.2.0, pond-files 1.1.2, pond-profiles 1.4.0; leader 2.0.1.

### 1.11.1 (2026-11-16)

- pond-tabs 1.5.0: drag a panel button onto another to reorder them. Other mods unchanged: workbench 1.0.0, pond-agents 1.3.0, git 1.4.0, git-conflicts 1.1.2, todos 1.2.0, servers 1.2.0, remote-checker 1.4.1, skills 1.2.0, pond-files 1.1.2, pond-profiles 1.4.0; leader 2.0.1.

### 1.11.0 (2026-11-16)

- workbench 1.0.0 (new): a **Find** panel (search across files, find & replace, go to file, format with the repo's own tools, delete duplicate lines), leader `/`. Other mods unchanged: pond-agents 1.3.0, git 1.4.0, git-conflicts 1.1.2, todos 1.2.0, servers 1.2.0, remote-checker 1.4.1, skills 1.2.0, pond-files 1.1.2, pond-tabs 1.4.0, pond-profiles 1.4.0; leader 2.0.1.

### 1.10.1 (2026-11-16)

- pond-agents 1.3.0: grouped by space by default, with each space's color and state sections inside; compact rows; folded groups remembered. Other mods unchanged: git 1.4.0, git-conflicts 1.1.2, todos 1.2.0, servers 1.2.0, remote-checker 1.4.1, skills 1.2.0, pond-files 1.1.2, pond-tabs 1.4.0, pond-profiles 1.4.0; leader 2.0.1.

### 1.10.0 (2026-11-13)

- No Changes button: the `changes` slot (gitview) is gone from the panel stack, and nothing in `pond` needs gitview any more; Git's Files section reviews and stages changes. git 1.4.0: lazygit's commit dialog (summary + description) and `git.toggle`. Other mods unchanged: git-conflicts 1.1.2, todos 1.2.0, servers 1.2.0, remote-checker 1.4.1, skills 1.2.0, pond-files 1.1.2, pond-tabs 1.4.0, pond-agents 1.2.2, pond-profiles 1.4.0; leader 2.0.1.

### 1.9.0 (2026-11-13)

- git 1.3.0: a Files section (`2`, a tree under `/`) with a review diff beside it (stage, unstage or discard hunks or picked lines, review notes to an agent, Ask AI, which side of a merge each change comes from); the panel widens while Files shows. remote-checker 1.4.1: its button is GH (leader `G`). Other mods unchanged: git-conflicts 1.1.2, todos 1.2.0, servers 1.2.0, skills 1.2.0, pond-files 1.1.2, pond-tabs 1.4.0, pond-agents 1.2.2, pond-profiles 1.4.0; leader 2.0.1 (a fix for `e`).

### 1.8.1 (2026-11-13)

- remote-checker 1.4.0: `O` opens a list row's PR on GitHub, `]` / `[` switch tabs, section jumps moved to `}` / `{`. Other mods unchanged: git 1.2.0, git-conflicts 1.1.2, todos 1.2.0, servers 1.2.0, skills 1.2.0, pond-files 1.1.2, pond-tabs 1.4.0, pond-agents 1.2.2, pond-profiles 1.4.0.

### 1.8.0 (2026-11-13)

- remote-checker 1.3.0: Mine / Review / Search tabs, a GitHub account per space from the header's avatar, and a setup screen that installs and signs in `gh`. Other mods unchanged: git 1.2.0, git-conflicts 1.1.2, todos 1.2.0, servers 1.2.0, skills 1.2.0, pond-files 1.1.2, pond-tabs 1.4.0, pond-agents 1.2.2, pond-profiles 1.4.0.

### 1.7.0 (2026-11-13)

- Every panel works on its own: the tab bar (pond-tabs 1.4.0) draws a button per panel in `panel-body` from each mod's `mod.json`, adds newly installed panel mods there, and the leader (2.0.0) finds panels the same way. No change to how `pond` looks. Mods at: git 1.2.0, git-conflicts 1.1.2, todos 1.2.0, servers 1.2.0, remote-checker 1.2.0, skills 1.2.0, pond-files 1.1.2, pond-tabs 1.4.0, pond-agents 1.2.2, pond-profiles 1.4.0, leader 2.0.0; changes-expand 1.0.0 unchanged.

### 1.6.1 (2026-11-12)

- Update pills only show when there's an update ("Update available"), and panels check each time they're opened (shared `update.js`). Mods at: git 1.1.2, git-conflicts 1.1.2, todos 1.1.2, servers 1.1.2, remote-checker 1.1.2, skills 1.1.2, pond-files 1.1.2, pond-tabs 1.3.1, pond-agents 1.2.2, pond-profiles 1.3.3; leader 1.1.0 and changes-expand 1.0.0 unchanged.

### 1.6.0 (2026-11-12)

- The layout updates itself: a "Pond ↑ x.y.z" pill in the tab bar (pond-tabs 1.3.0). Mods at: git 1.1.1, git-conflicts 1.1.1, todos 1.1.1, servers 1.1.1, remote-checker 1.1.1, skills 1.1.1, pond-files 1.1.1, pond-tabs 1.3.0, pond-agents 1.2.1, pond-profiles 1.3.2; leader 1.1.0 and changes-expand 1.0.0 unchanged.

### 1.5.0 (2026-11-12)

- Every panel updates itself: an update pill in the Git, Conflicts, Todos, Servers, PR, Skills and Files headers, the tab bar and the agents list (shared `update.js`). Mods at: git 1.1.0, git-conflicts 1.1.0, todos 1.1.0, servers 1.1.0, remote-checker 1.1.0, skills 1.1.0, pond-files 1.1.0, pond-tabs 1.2.0, pond-agents 1.2.0, pond-profiles 1.3.1; leader 1.1.0 and changes-expand 1.0.0 unchanged.

### 1.4.0 (2026-11-12)

- pond-profiles 1.3.0 (header button to update the Claude panel on its own). Mods at: pond-agents 1.1.1, pond-tabs 1.1.0, servers 1.0.1, pond-profiles 1.3.0; others 1.0.0.

### 1.3.0 (2026-11-12)

- pond-profiles 1.2.0 (✕ in setup goes back to the panel). Mods at: pond-agents 1.1.1, pond-tabs 1.1.0, servers 1.0.1, pond-profiles 1.2.0; others 1.0.0.

### 1.2.0 (2026-11-12)

- pond-profiles 1.1.0 (edit profile variables, optional status line for context bars), pond-agents 1.1.1 (badges without a status line). Mods at: pond-agents 1.1.1, pond-tabs 1.1.0, servers 1.0.1, pond-profiles 1.1.0; others 1.0.0.

### 1.1.1 (2026-11-12)

- pond-profiles 1.0.1 (setup's PATH step). Mods at: pond-agents 1.1.0, pond-tabs 1.1.0, servers 1.0.1, pond-profiles 1.0.1; others 1.0.0.

### 1.1.0 (2026-11-12)

- Claude profiles panel (`pond-profiles` 1.0.0, panel child `profiles`) with an account button on the tab bar and account badges in the agents list. Mods at: pond-agents 1.1.0, pond-tabs 1.1.0, servers 1.0.1, pond-profiles 1.0.0; others unchanged (1.0.0).

### 1.0.1 (2026-11-11)

- The system-stats block (`sysstat`, a third-party mod not in this repo) is gone from the published layout, so it no longer leaves an empty strip; Watch out says how to add it back. Mods unchanged (all 1.0.0).

### 1.0.0 (2026-11-11)

- First versioned release. Mods at: pond-agents 1.0.0, pond-files 1.0.0, pond-tabs 1.0.0, git 1.0.0, skills 1.0.0, todos 1.0.0, servers 1.0.0, remote-checker 1.0.0.
- Agents list: figure sets per space (pond-agents) (2026-11-11).
- Git: Conflicts pane (2026-11-10). PR panel (remote-checker) on the tab bar (2026-11-09).
