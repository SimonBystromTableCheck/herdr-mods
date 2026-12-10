# Agent Chat

A chat view for the agent in the shown tab. Instead of the terminal, the person sees the conversation
as a chat: their messages as bubbles on the right, the agent's replies as Markdown with code blocks,
diagrams and folded tool steps, and a rounded message box at the bottom that types into the live
terminal. Under the box: the model (a menu to switch it), the effort, the permission mode and how full
the context is. When the agent asks a question, its choices show as a card above the box. A button in
the header flips between Chat and the real terminal, and each conversation remembers which one it was
left in. It works with Claude Code, Codex, Pi and OpenCode, on this computer or another machine.
Originally from azaeldrm's Harness layout (github.com/azaeldrm/harns-layout, MIT), adapted for the
Pond layout by Anthony Chapé (github.com/anthonychape-tc/herdr-pond), published here with his
permission.

**Install:** tell your Herdr agent "Install the Herdr mod at
https://github.com/SimonBystromTableCheck/herdr-mods/tree/main/agent-chat". What the agent does:

1. Copy `mods/agent-chat/` into `~/.config/herdr-app/mods/` and run
   `herdr-app check ~/.config/herdr-app/mods/agent-chat`.
2. Put it in a personal layout (Herdr's own are read-only: clone `main` first with
   `herdr-app do layout.clone '{"name":"main","as":"my-main"}'`). Replace the `{"tab":"active"}`
   block with a stack `"id": "chat-view"` of two blocks: `"id": "chat-panel"` with
   `"content": {"mod": "agent-chat"}`, and `"id": "terminal-panel"` holding the old
   `{"tab": "active", "pane": {...}}` content with a pane header of the same mod:
   `"header": {"content": {"mod": "agent-chat"}, "height": 42, "position": "top", "reveal": "always"}`
   (and `"lone": true` so a single pane gets it too). The ids must be exactly these: the mod switches
   with `layout.select {stack: "chat-view", child}`. On `pond-tree` (this repo) it already is.

**Version:** 1.8.1 (see Changes at the end; also `"version"` in `mod.json`).

**Update:** tell your Herdr agent "update my herdr mods". It follows `UPDATE.md` from this repo, which
checks `versions.json` and offers every newer version of the mods and layouts you have from here, with
a backup of each. This mod has no update pill. By hand: replace `mods/agent-chat/` with this folder's
copy. Shared state (drafts, views, read positions) lives outside the mod folder and is kept.

## What you see

- **Chat** (the `chat-panel` block): a card filling its block (`background`, 1px `border`, radius 10).
  - **Header**, 42px: the program's 15px icon (a Claude agent shows Pond's 16px duck, its mood the
    agent's status), the terminal's title in 13px `muted`, on hover the pane buttons (split, zoom,
    close), a status badge, and the Chat/Terminal toggle.
  - **Conversation**, a centered column at most 740px wide, scrolling, newest at the bottom: the
    person's messages as bubbles (with image thumbnails), replies as Markdown, code blocks with a copy
    button, mermaid diagrams drawn natively with Copy image / Copy code buttons, a row of folded tool
    steps per turn (click to open, each step with its command, diff or output), and under each reply a
    copy button and a 112px **Send to Notes** button. A turn's slow and background shell commands (tests,
    builds, watchers) are pulled out of its tool steps into a **commands card**: "2 commands · 1 in the
    background · 1 running", a line per command with its state, `background`/`watch` chip, exit code and
    running time; a click opens it to show the command and its last 12 output lines (live for a background one).
  - **Status line**, 24px, 11.5px text: while working, a `accent` spark cycling `·✢✶✻✽` and the
    agent's activity ("Reading files…") with the turn's running time; after a turn, `✻ Worked for 3m
    50s` in `dim`; while a shell command runs it says what instead ("Running vitest (background) 1m 12s ·
    scout: rg 4s", the lead's commands and subagents' unfinished Bash steps), even after the turn ends; a dot and "machine isn't answering · messages as of 14:02" with **Retry** when reads fail.
    While Claude Code compacts, a pulsing gauge, "Compacting conversation" and a thin sweeping bar
    (with "context was full" for an automatic one) and how long it has taken.
    A question from the agent replaces it with the **question card** (below).
  - **Message box**: radius 18, `surface`, 1px `input` border, 15px text, attachments above the text,
    the agent's suggested next prompt as a dim line above the box (click to use it), and a 32px round
    button: `accent` arrow to send, or a `foreground` stop square while the agent works and the box is empty.
  - **Footer**, 24px: the model chip (duck or program icon, model name, chevron), effort (zap icon),
    mode (shield icon), and at the right the context: gauge, `used / window` tokens and a 96px bar
    (`accent`, orange from 80%, red from 95%).
  - Empty states: grey placeholder bubbles pulsing while a conversation is first read; for a
    conversation not started yet, the logo (the duck for Claude) and "What would you like to build today?".
- **Terminal** (the `terminal-panel` pane header): 42px header per pane on `background` with a bottom
  `border`: icon or duck, program name (`foreground`, max 260px), the folder in `dim` (`~` for home),
  pane buttons on hover, the status badge, and a toggle back to Chat for supported agents.
- Optional, only with `props: {"backdrop": true}`: an animated scene behind the chat (sharks,
  jellyfish, sky, rain), dimmed behind a conversation, with a pill bottom-right to switch scenes.

## How it behaves

- **Which agent:** the focused tab's supported agent (the focused terminal if the tab has several).
  A tab without one shows the terminal. Each session opens on the view it was last left in, else Chat
  (shared `herdr-chat.default-view: "terminal"` changes that; `herdr-chat.chat: false` turns Chat off).
  Switching the stack another way (a key bound to `layout.select`) is adopted as that session's choice.
- **Reading:** a Python reader (`readers/*.py`, joined and run with `python3 -c`, on the agent's own
  machine for remote agents) finds the terminal's log and returns new lines from an offset. Claude
  Code: `~/.claude` or the process's `CLAUDE_CONFIG_DIR` (found via `/proc` or `ps eww`), matched
  by the session record whose process runs in the terminal. Codex: `$CODEX_HOME` or `~/.codex`
  `sessions/**/rollout-*.jsonl`. Pi: `~/.pi/agent/sessions`. OpenCode: its SQLite
  `~/.local/share/opencode/opencode.db`, read-only. The found log is remembered (shared
  `herdr-chat.paths`). Local logs are re-read when their folder changes (`watchFolder`), otherwise
  polled (about every 1.5 s while working, 3 s while waiting).
- **Sending:** Enter sends, Shift+Enter is a new line. The text is typed into the terminal with
  `hc send`; Codex messages go through Codex's app-server daemon when it has the conversation open.
  The message shows at once and is replaced by the logged one. Esc (or the stop button) interrupts a
  working agent (`hc interrupt`); a just-sent message it retracts goes back into the box.
- **Drafts:** the box keeps a draft per session (shared `herdr-chat.drafts`), and for Claude Code,
  Codex and Pi mirrors it with the agent's own input box when switching between Chat and Terminal
  (`input-box.py`, which attaches to the terminal; not on Windows).
- **Images:** drop or paste (Ctrl/Cmd+V with only an image on the clipboard) images or PDFs; a preview
  copy goes to `cache/agent-chat/`, the file is placed beside the terminal with `hc put`, then
  mentioned (`@path`, Claude Code), pasted (Codex) or given as a path (Pi, OpenCode).
- **Dictation (VoiceInk, macOS):** text VoiceInk pastes into the box gets a mic chip above the box
  ("Dictated #1 · 9 words ×", in the theme's magenta, `ansi5`): a click selects that text in the box, ×
  takes it out, and it follows edits around or inside the text until sending. A dictation long enough
  to fold shows as a "Dictated text" paste card instead. The sent bubble then says "Dictated" (90% or
  more of it) or "Partly dictated", with the dictated words underlaid.
- **Files:** an `@` starting a word opens a file menu over the box: the agent's folder (`git ls-files -co
  --exclude-standard`, else `rg --files`, else `find`, at most 20000, listed in the background and kept 30 s
  while open), ranked by name prefix, name, path, then letters in order; a query with `/` lists under that
  path first. ↑/↓ move, Enter or Tab inserts (`@path`, `@"path"` with spaces, Claude Code and OpenCode;
  the bare path for Codex); a folder keeps the menu open for the next level. Esc closes it.
- **Commands:** for Claude Code, `model/commands.py` reads the lead's Bash and Monitor calls, their
  results and task notifications from the log, and tails background output files (every second while
  something runs, 6 s otherwise). Background and watch commands always get a card; foreground ones once
  they've run 3 s (or took 8 s). They also show as nodes in the pinned subagent timeline at the left
  (`$` for a command, `BG` for a background one), folded to one line once done.
- **Scrolling:** the chat follows new output only while it's at the end. Scrolling toward history (wheel,
  trackpad or scrollbar) leaves it where it is while the agent goes on, as a terminal does; scrolling back
  to the end, the ↓ button, or sending a message follows again.
- **Skills:** typing the harness's trigger (`/`, `$` or `@`) opens a skill menu from its skill folders
  and the log; ↑/↓ move, Tab accepts, Esc closes.
- **Compaction divider:** where Claude Code compacted the conversation, a rule with a pill in the
  middle: gauge icon, "Conversation compacted", "271k → 15k tokens · auto (or /compact) · took 41s".
  Clicking it opens the summary the agent continues from, rendered as markdown.
- **Question card:** permission prompts and multiple-choice questions read off the screen
  (`hc read`) show as a card with numbered options, multi-select, tabs and a text row; picking one
  presses the keys in the terminal (Codex daemon requests are answered through the daemon).
- **Model menu:** lists the models for the agent's source, read when the menu opens (below); picking
  one types `/model <id>`, and if the terminal refuses, drives its own `/model` menu by name, answers
  "Switch model?" with yes, and reports what the terminal really switched to. Effort: a menu
  (`/effort <level>`, Claude Code; Codex via `/model … --reasoning=`) or, for Pi, a click for the next
  level. Mode: a click presses the harness's cycle key (Shift+Tab, OpenCode Tab) and reads the new one off the screen.
- **Seen:** looking at a `done` agent in Chat labels it `herdr.seen=<turn>`, as showing its terminal does.
- **Agent statuses:** working = spark and timer (duck jabbing), blocked = question card or status
  badge (duck angry, then scowling), done = badge (duck hopping, blushing), idle = nothing (duck bobbing).
- **Keys in the box:** chords keys.json gives the app (every bound `ctrl-<letter>` in `global` or a
  `layout:` section, plus `alt-shift-up/down`) run their binding instead of editing text.

## Routing (optional): routed briefs, subagents and their setup

Type `#research`, `#review`, `#fix`… in the composer (or let it suggest tags from your words, → to accept) and the
message goes out as a **routed brief**: your text, then a `## Route` section that splits the work into stages and names
which subagents run each one (scouts, a reviewer, a security reviewer, task, sonic) and on which model. The lead (the
chat's agent) dispatches them; the chat shows them as one **Route card**: each stage, each subagent's state (waiting,
running, stopping, stopped, done, failed), its model and whether Agent Router ran it, and a receipt of what they spent.
Click a subagent's line for its brief, its last steps and what it's saying or reported; **Stop** (■) asks the lead to stop
just that one (Claude Code's `TaskStop`). Every routed send is recorded in a local SQLite file, and the strip under the
brief shows whether it was a hit.

Everything below is optional: without any of it the chat works as before, tags still build briefs, and subagents run
as Claude Code's own `Explore` / `general-purpose`.

| Piece | What it adds | Set it up | Without it |
| --- | --- | --- | --- |
| `python3` (`py -3` on Windows) | route telemetry, the card's subagent details | install Python 3 (stdlib only) | sending works; no telemetry, no Route card details |
| `route-telemetry.sqlite` | the record of every routed send | nothing: created on first use in `~/.config/herdr-app/` (`ROUTE_TELEMETRY_DB` overrides) | — |
| `route-tags.json` | your tags: words, roles, brief line | nothing: written with 8 defaults the first time the chat opens; edit it or use the Routing window's Tags tab | — |
| the `/route` skill | the lead loads the routing protocol (dispatch, labels, receipt) | the **Set up routing** wizard installs it into `$CLAUDE_CONFIG_DIR/skills/route` (else `~/.claude/skills/route`); `install.sh` does too | the brief goes as plain text; the lead follows its `## Route` section on its own |
| [Agent Router](https://github.com/alexandernicholson/agent-router) | pins each role to a model (Haiku scouts, Opus reviewer…) | in Claude Code: `/plugin marketplace add alexandernicholson/agent-router`, then `/plugin install agent-router@agent-router-tools`; set all five role models (`scout_model`, `reviewer_model`, `security_reviewer_model`, `task_model`, `sonic_model`) in the plugin's options, or with pond-profiles' setup wizard / the Routing window's Tags tab | roles run as `Explore` / `general-purpose` with a `model` hint |
| a gateway profile | Agent Router only routes when Claude Code talks to an Anthropic-compatible endpoint (`ANTHROPIC_BASE_URL`) | a [`pond-profiles`](../pond-profiles/) (cvm) profile whose env sets `ANTHROPIC_BASE_URL` | the composer says "Agent Router is off" and uses the fallback types |
| [`pond-routing`](../pond-routing/) | the Routing window: hits and misses over time, every route, the Tags editor, a Claude coach | the **Set up routing** wizard (below) installs it | no window; `pond-chrome`'s ⇄ button opens the wizard |

**Set up routing** is a wizard (a dialog, like the Claude panel's setup): Python 3, the `/route` skill, the Routing window, then Agent Router (optional), each with its state and an Install button. The skill and the window are copied from a shallow `git clone` of this repo (needs git), never over an existing folder. It opens from pond-chrome's ⇄ button (until both are installed; a dot shows on it), from **set up routing…** in the Route popover, and from a click on a routed brief while they're missing; with both installed those open the Routing window. Skills are looked
up in `$CLAUDE_CONFIG_DIR/skills` when that is set, else `~/.claude/skills`.

`python3 -I mods/agent-chat/model/route_telemetry.py report` prints the last routes in a terminal (`show <id>`, `--json`).

## Built from

- `main.js` (the chat, or a pane header when `props().pane` is set, or a diagram viewer dialog),
  `header.js`, `common.js` (views and the `chat-view` stack), `terminal-fix3.js` (agents, `hc`),
  `components/` (chat list, composer, question card, session reader, skill menu, diagram viewer),
  `model/` (transcript, prompts, skills, runs-with, `files.js` for the `@` menu, `commands.js` + `commands.py`
  for the commands card), `components/file-menu.js`, `ui/commands-card.js`, `ui/`, `harnesses/` (one adapter per program:
  `claude-code`, `codex`, `pi`, `opencode`, with its image style, box, skills, modes and switch keys),
  `readers/*.py` in `manifest.json` order, `duck.js` (Pond's duck in native divs), `backdrop/`,
  `icons/*.svg`, helper scripts `input-box.py`, `prepare-image.sh/.ps1`, `copy-image.sh/.ps1`, `send.ps1`.
- Routing: `model/route.js` (tags, detect, plan, the brief), `components/route-bar.js` (suggested tags, the plan),
  `model/route-telemetry.js` + `model/route_telemetry.py` (SQLite record and verdicts), `model/runs.js` +
  `model/subagents.py` (the Route card's subagents, read from Claude Code's `<session>/subagents/`), `ui/agents-card.js`,
  `gateway.js` (a gateway profile's model catalog), `routing-setup.js` (what's installed; the Set up routing wizard, opened as an agent-chat dialog with `props.routingSetup`).
- Vendored: `vendor/pele` (mermaid diagram layout, MIT, kepano) and `backdrop/vendor/ascii-sharks`
  (MIT, drewdi). The mod's own `LICENSE` is azaeldrm's MIT licence.
- `herdr`: `agents`, `terminals`, `panes`, `spaces`, `focused`, `layout`, `theme`, `shared`, `setShared`,
  `props`, `run`, `hc`, `exec`, `readTextFile`, `writeTextFile`, `watchFolder`, `openOverlay`,
  `appHome`, `home`, `commands`, `window`; `fs/promises`.
- Commands: `layout.select {stack: "chat-view"}`, `pane.focus`, `pane.split`, `pane.zoom`, `pane.close`,
  `tab.new` (Notes install offer), and whatever keys.json binds to passed chords.
- Shared mods: `confirm` (the Notes offer). Optional: `pond-profiles`, `notes` (both this repo).
- **Runs:** `python3` (readers; on Windows `py -3` or `python`), `hc` (`read`, `send`, `keys`,
  `interrupt`, `put`, `label`, `ls`, `attach --observe`), `git rev-parse` (Send to Notes),
  `claude -p "/model"` (model list on a non-gateway profile), `python3 mods/pond-profiles/ctl.py models
  <profile>` (gateway catalog), `sh`/`rm`/`find`/`mkdir` for its cache, and for copying a diagram one of
  `rsvg-convert`, `magick`, `convert`, `inkscape`, `qlmanage`, then `osascript`, `wl-copy` or `xclip`.
- **Reads outside its folder:** agents' session logs (above), skill folders (`~/.claude/skills`,
  `~/.codex/skills`, `~/.agents/skills`, `~/.pi/agent/skills`, `~/.config/opencode/skills` and the
  project's), `~/.pi/agent/models.json`, `keys.json`, `notes.json`, `~/.cvm/active-profile` and
  `~/.cvm/profiles/<profile>.env` (only whether it sets `ANTHROPIC_BASE_URL`). **Writes:** `cache/agent-chat/`,
  `cache/diagrams/`, and with Send to Notes the Notes vault. No network of its own; `ctl.py` asks the
  gateway, and `claude -p` talks to Anthropic.

## Watch out

- **Models per profile need pond-profiles.** The terminal's `herdr.claude-profile` label (else
  `~/.cvm/active-profile`) picks a profile; a gateway profile's models come from
  `mods/pond-profiles/ctl.py`. Without pond-profiles (or cvm) there's no profile: the menu reads
  `claude -p "/model"` (an extra Claude call each time the menu opens, kept 15 s), and if that fails
  shows the fixed aliases (Default, Opus, Sonnet, Haiku). The context bar uses the `claude.model` and
  `claude.context` labels pond-profiles' status line writes; without them it uses the log's numbers.
- **Send to Notes needs the `notes` mod.** Without `mods/notes/mod.json`, a click opens a confirm
  that starts a Claude tab in the Herdr home to install it from this repo. With Notes but no vault in
  `notes.json`, the note line says "Notes has no vault yet: set one in the Notes panel". In a git repo
  the message goes under `## Notes` of `<vault>/<folder>/<repo>/<branch>.md` (made, with its repo note,
  when missing); outside one, into a note at the vault root named after its first line.
- Without `python3` nothing is read ("Reading conversations … needs Python 3" on Windows). Remote
  agents need `python3` and `hc` on that machine.
- The layout ids `chat-view`, `chat-panel`, `terminal-panel` are hard-coded. Without that stack,
  the toggle does nothing and the chat only shows where placed.
- Reading other programs' logs and screens is heuristic: a new release of Claude Code, Codex, Pi or
  OpenCode that changes its log format or prompt drawing can break reading or the question card.
- Shared keys still carry the old name `herdr-chat.*`; `harness.context-bar: "health"` (from Harness's
  settings) switches the gauge to a heart and "% left".
- A 100 ms timer drives the view (cheap checks; reads are rate-limited). Error text renders in place
  as "herdr-chat init/render error" rather than blanking.
- **Dictation is told apart by the clipboard:** VoiceInk's dictation pastes carry a
  `com.VoiceInk.PasteSession` pasteboard type (its Copy button doesn't). When inserted text matches the
  clipboard, `model/voice.js` asks for that type through `osascript` (about 100 ms, before VoiceInk puts
  the old clipboard back). VoiceInk's "Direct Typing" paste method skips the clipboard, so nothing is
  marked; pasting a VoiceInk result again while it's still on the clipboard counts as dictated. Chips
  live in memory (a reload or pulling the terminal's draft drops them); sent messages are remembered by
  a whitespace-free fingerprint in shared `herdr-chat.sent-voice`.
- **Commands cards are drawn as agents-part rows** (virtual-list rows can't hold handlers; main.js hit-tests
  clicks). Their height key is a per-row `sig` (output line count, live, folded), never the reader's version:
  re-measuring every card each second overran the render limit and froze the list. A foreground command's
  output only shows once Claude Code logs its result; only background ones have a live file to tail.
- **Follow-the-end is released by the person only:** a wheel move up, or the offset moving up with more than
  40 px below. New rows re-ask for a scroll to the end on every measure, so following must never be recomputed
  as "not at the bottom" from a row that grew before the list caught up.
- The diagram viewer opens this same mod as a dialog (`props` marks it); keep the folder name `agent-chat`.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/agent-chat` passes.
- In a layout with the `chat-view` stack, a tab running Claude Code shows the chat with its history;
  the header toggle shows the terminal (with the 42px header) and back.
- Typing a message and pressing Enter shows it as a bubble at once, and it appears in the terminal.
- While the agent works the status line shows the spark and a running timer; Esc stops it.
- A permission prompt shows as a card; clicking an option answers it in the terminal.
- The model chip opens a list; picking another model switches the terminal and the chip follows.
- Dropping an image attaches it and the agent receives it.
- A mermaid block in a reply draws as a diagram; Copy code puts its source on the clipboard.
- Send to Notes without the notes mod opens the install confirm.
- A Codex, Pi or OpenCode tab also shows its conversation.
- Typing `@mai` lists `main.js` first; Enter puts `@main.js ` in the box.
- A background `sleep 20` in Claude Code shows a commands card "1 command · 1 in the background · 1 running",
  the status line says "Running …", and it turns to a check with `exit 0` when it ends.
- Scrolled up while the agent streams, the chat stays put; scrolling back to the end follows again.

## Changes

### 1.8.1 (2026-12-10)

- The chat no longer jumps to the end while you're scrolled up: it follows new output only while at the end, as a terminal does.

### 1.8.0 (2026-12-10)

- Commands card: a turn's slow and background shell commands (tests, builds, watchers) with their state, time, exit code and last output lines.
- The status line says which command is running ("Running vitest (background) 1m 12s"), including subagents' and background ones after the turn.
- Commands appear in the pinned subagent timeline beside the subagents.

### 1.7.0 (2026-12-10)

- `@` file menu: typing `@` lists the agent's folder (git, rg or find), ranked as you type; Enter or Tab inserts the path.

### 1.6.0 (2026-12-09)

- Dictated text (VoiceInk on macOS) is marked: a mic chip above the box per dictation (click selects it, × removes it), "Dictated text" on a folded dictation's paste card, and "Dictated" / "Partly dictated" under the sent bubble, with the dictated words underlaid.

### 1.5.0 (2026-12-07)

- Compaction shows: a "Compacting conversation" status line while it runs (read off the screen), and a "Conversation compacted" divider where it happened, with tokens before → after, auto or /compact, how long it took, and a click that opens the summary the agent continues from. The Claude Code reader emits these as `K|` lines.
- Running subagent cards are calmer: a small spinner instead of the moving bar, and no live tool-call subtitle.
- Fixed: a long transcript could overrun Herdr's render time limit (the active terminal was looked up once per row); a render error now shows its stack.

### 1.4.0 (2026-12-03)

- **Set up routing** wizard replaces 1.3.0's confirm-and-Claude-tab: Python 3, the `/route` skill, the Routing window and Agent Router (optional) as steps, installed in place from this repo. Opened by pond-chrome's ⇄ button, the Route popover and a click on a routed brief.
- Fixed: the strip under a routed brief had a click handler inside the chat's virtual list, which made Herdr refuse to draw that message (a red "could not be drawn" box). A click on the brief opens routing instead.
- Fixed: "is it installed" checks treated a missing file as present (`readTextFile` gives null, it doesn't fail), so Send to Notes never offered to install Notes and routing thought it was set up.
- The Route popover no longer says the lead loads the route skill when there's no skill.

### 1.3.0 (2026-12-03)

- **Routed briefs** (`#tags` in the composer): a brief that hands stages to cheaper subagents, a live Route card (each subagent's state, model and Agent Router, Stop per subagent, its brief and last steps), a receipt, and a strip under the brief with the route's verdict, recorded in a local `route-telemetry.sqlite`. All optional; see "Routing (optional)".
- **Set up routing:** while the `/route` skill or the Routing window is missing, the Route popover offers to install the [pond-routing](../pond-routing/) item (a confirm, then a Claude tab installs it). The strip under a routed brief opens the Routing window, or the same offer.
- Per-kind "needs your input" cards (permission, question, error) with Retry; API errors and Claude Code's retries show in the chat and on the Route card.
- From Anthony Chapé's herdr-pond (58b12f5, 33e3c20): plan strip, prompts and context actions, files per turn in a diff viewer, todo parsing, web chips, folded "Said" steps, image thumbnails, ctrl-shift-up/down.
- The gateway model catalog is now `gateway.js`, for any gateway.

### 1.2.2 (2026-11-27)

- Takes in Anthony Chapé's fix from herdr-pond (c48172c): after a resize or a switch, only rows on or near the screen are measured again (at most 16 per frame), instead of every row, which could overrun the view's time limit ("This view could not be re-rendered").

### 1.2.1 (2026-11-27)

- On a narrow chat the message column keeps a 40 px lane on the right for the floating navigator (previous / next message, search), so bubbles no longer run under it. Wide chats are unchanged.
- Untracked files no longer count as changes: Commit and Commit & push show only for tracked changes, so a clean, pushed branch with scratch files doesn't offer them.

### 1.2.0 (2026-11-27)

- Takes in the newer changes from Anthony Chapé's herdr-pond (github.com/anthonychape-tc/herdr-pond): send an image with no text; git chips and buttons in the chat (commit, push, merge, tags: `components/git-actions.js`, `model/git.js`), commit and PR references linked to the repo, search and message times.
- Vendored Pele updated to his build (1.13.0, split into `vendor/pele/chunks/`), and the ascii-sharks backdrop with `species.js`.
- Your local behaviour is kept: the chat box retaking focus, screen-read replies and HTML shown as text in messages.

### 1.1.0 (2026-11-27)

- The chat box takes the keyboard reliably when focus comes back to the chat (leader+h, a panel's Esc): it retries for up to a second and its border turns the accent colour while focused.
- New `model/screen-reply.js`, plus reader, session, harness and row updates for how replies and question cards are read from the screen.

### 1.0.0 (2026-11-26)

- First published here.
- Originally from azaeldrm's Harness layout (github.com/azaeldrm/harns-layout, MIT), adapted for the
  Pond layout (duck, gateway model catalog via pond-profiles, Send to Notes) by Anthony Chapé
  (github.com/anthonychape-tc/herdr-pond), published with his permission. Includes pele (MIT, kepano)
  and ascii-sharks (MIT, drewdi).
