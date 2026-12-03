---
name: route
description: Run a routed brief sent from Herdr's chat — a user message with a "## Route" section and a "Route id:" line. Load it first whenever such a message arrives (the brief asks for it); never for any other message.
argument-hint: <the route id, or the brief when typed as /route>
---

The user sent a routed brief: their task, then a `## Route` section that splits it into stages and names which subagent types run each one. You are the **lead**: the strong model in this conversation. Your job is to plan, hand the listed stages to the cheaper, faster subagents named, check what they bring back and finish the work. Delegation is explicitly requested, so dispatch the roles as listed instead of doing their work yourself. Every route is tracked by its route id (Herdr's route telemetry reads this conversation afterwards), so follow the brief exactly and say where you deviated.

$ARGUMENTS

## How to run it

1. **Read the brief.** The text before `## Route` is the task as the user wrote it. Each numbered stage names a tag, who runs it ("you" plus any subagents, with counts) and an instruction, with its questions and fields.
2. **Dispatch before you dig.** Don't search or read the code yourself for what a scout is asked to find. Send the scouts first and work from their reports. Read a file yourself only for a detail a report left out.
3. **One Agent call per subagent listed.** Use the `subagent_type` exactly as written. Where the brief names a model ("Explore (model: haiku)", "general-purpose with model opus"), pass it as the Agent tool's `model`. Where it names an exact model in parentheses ("Explore (claude-haiku-5-5 · medium)"), Agent Router pins that model itself: pass no `model`.
4. **Label each call.** Start every Agent call's `description` with its role in brackets: `[scout]`, `[task]`, `[sonic]`, `[reviewer]` or `[security]` (e.g. `[scout] Find where tabs pick a model`). The telemetry counts roles by this label.
5. **Never set `name` and never fork.** A named Agent call becomes an agent-team teammate on the teammate model, not the role's model. Agent Router refuses forks and unlisted types.
6. **Parallel where independent.** Scouts with separate questions go out in one message, one question each, with the paths they need and what to return (findings with file:line, compressed). Task agents that would edit the same files get `isolation: "worktree"`.
7. **Your stages are yours.** Where a stage says "you", do it yourself and run the relevant checks.
8. **Reviewer and security run last**, over the finished diff (the reviewer reads `git diff` itself; the security reviewer gets the changed paths). Fix what they confirm; say what you didn't fix and why.
9. **Sonic gets mechanical edits only**, with the exact files and changes.
10. **If a type is refused**, use the fallback the brief gives (or `general-purpose` with the role's model) and say so once.
11. **If a subagent's report is wrong or thin**, re-dispatch that part once with a sharper prompt, or do it yourself, and note it in the receipt. If your own stage fails twice, stop and say so rather than going on silently.

## When you finish

End with `Receipt (<route id>)`, one line per stage: the stage, who ran it and on which model, and what came out (files changed, findings, open questions). Then list any deviation from the plan, and anything the user has to decide.
