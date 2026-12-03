// Routing's optional pieces from herdr-mods: the lead's /route skill and the Routing window (the pond-routing item ships
// both). Without them routed briefs still work (they carry their own rules); this offers the install, as offerNotes does.

import { appHome, readTextFile, openOverlay, run } from "herdr";
import { claudeDir } from "./model/route.js";

const REPO = "https://github.com/SimonBystromTableCheck/herdr-mods";

const exists = path => readTextFile(path).then(() => true, () => false);

/** What's installed: { skill, window } (the /route skill, mods/pond-routing). */
export async function routingPieces() {
  const [skill, window] = await Promise.all([
    exists(`${await claudeDir()}/skills/route/SKILL.md`),
    exists(`${appHome()}/mods/pond-routing/mod.json`),
  ]);
  return { skill, window };
}

/** Asks, then starts Claude in the Herdr home to install the pond-routing item (mod + skill). */
export function offerRouting(have = {}) {
  const missing = [!have.skill && "the /route skill", !have.window && "the Routing window"].filter(Boolean);
  const task = [
    `Install the "pond-routing" item from ${REPO}: its mod is pond-routing/mods/pond-routing, its Claude Code skill`,
    `pond-routing/skills/route, its brief pond-routing/RECIPE.md. Follow AGENTS.md's "Layouts and mods other people made"`,
    `steps for a mod: read the recipe and every file first, tell me what it reaches outside its folder, copy the mod to`,
    `mods/pond-routing keeping its mod.json "source" (so updates find it) and the skill to ~/.claude/skills/route`,
    `($CLAUDE_CONFIG_DIR/skills/route if that is set). Never overwrite an existing folder that didn't come from that repo:`,
    `tell me instead. Run herdr-app check on the mod. Then tell me that routed briefs now load the skill in new sessions`,
    `and that the Routing window opens from the palette ("Routing telemetry") or pond-chrome's Routing button.`,
    `I already confirmed the install, so don't ask again whether to install.`,
  ].join(" ");
  openOverlay({ mod: "confirm", kind: "dialog", width: 460, props: {
    title: "Set up routing?",
    detail: `Routed briefs work without it, but ${missing.join(" and ") || "nothing"} ${missing.length > 1 ? "aren't" : "isn't"} installed. The pond-routing item from herdr-mods brings the /route skill (the lead's routing protocol) and the Routing window (every route, hits and misses, the Tags editor). A new Claude tab will install and check it.`,
    command: { name: "tab.new", args: { name: "Set up routing", folder: appHome(), argv: ["claude"], task } },
  } });
}

/** The Routing window when it's installed, else the setup offer. */
export async function openRouting() {
  const have = await routingPieces();
  if (have.window) run("mod.open", { name: "pond-routing" });
  else offerRouting(have);
}
