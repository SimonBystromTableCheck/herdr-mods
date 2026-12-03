// The Tags tab: what brings each route tag up (its words), who runs it (Agent Router roles, with each role's model) and
// the line it puts in the brief, edited by hand or from the suggestion log, tried on a prompt, reviewed, then saved:
// tags to ~/.config/herdr-app/route-tags.json (agent-chat reads it again within seconds). Role models are per Claude
// account (cvm profile): one with a gateway is routed by Agent Router, so its models go to Agent Router's options in
// ~/.claude/settings.json (route_telemetry.py set-roles; new sessions use them, or /agent-models-apply). Agent Router
// doesn't run on the others (claude.ai): their picks go to ~/.config/herdr-app/route-roles.json, which agent-chat's
// brief reads for the Agent tool's model (haiku, sonnet, opus or fable only). The pickers show the active profile, or
// the one chosen above them, with that account's models (the Claude panel's ctl.py catalog), and follow a switch.
//
// Tune with Claude: proposals from the coach (route_telemetry.py coach, one `claude -p`) and from the log's rules, each
// a list of operations Apply makes here, unsaved; a proposal shows as applied while the editor already says what it says.
//
// Matching copies agent-chat's model/route.js (compileTag, detect, plan): mods can't import each other. Keep in step.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, TextareaState, Textarea } from "gpui-base";
import { exec, appHome, home, readTextFile, writeTextFile, checking, window } from "herdr";
import { readdir } from "fs/promises";

const ICON = (n) => `mods/pond-routing/icons/${n}.svg`;
const TOOL = () => `${appHome()}/mods/agent-chat/model/route_telemetry.py`;
const TAGS = () => `${appHome()}/route-tags.json`;
const PICKS = () => `${appHome()}/route-roles.json`;
// What agent-chat's route.js uses when route-roles.json has nothing for a profile (DEFAULT_PICKS there: keep in step).
const DEFAULT_PICKS = { scout: "claude-haiku-5-5", task: "claude-sonnet-5-5", sonic: "claude-haiku-5-5", reviewer: "claude-opus-5-5", security: "claude-opus-5-5" };
const ALIASES = { haiku: "claude-haiku-5-5", sonnet: "claude-sonnet-5-5", opus: "claude-opus-5-5", fable: "claude-fable-5-2" };
// The Agent tool takes a family, not an id: any claude-<family>-… pick is that family's newest.
const familyOf = (m) => /^(?:claude-)?(haiku|sonnet|opus|fable)(?:-|$)/.exec(String(m ?? "").toLowerCase())?.[1] ?? null;
const MONO = "JetBrains Mono";
const ROLES = [["scout", "Scout", "finds the code"], ["task", "Task", "builds one part"], ["sonic", "Sonic", "mechanical edits"],
  ["reviewer", "Reviewer", "checks the diff"], ["security", "Security", "reads for holes"]];
const ONCE = new Set(["reviewer", "security"]);
const TYPE = { scout: "Explore", task: "general-purpose", sonic: "agent-router:sonic", reviewer: "agent-router:reviewer", security: "agent-router:security-reviewer" };
const MODELS = [["claude-haiku-5-5", "Haiku"], ["claude-sonnet-5-5", "Sonnet"], ["claude-opus-5-5", "Opus"]]; // when there's no catalog
const FAMILIES = ["haiku", "sonnet", "opus"]; // the quick chips: each family's newest in the account's list
const CTL = () => `${appHome()}/mods/pond-profiles/ctl.py`;
const ACTIVE = () => `${home()}/.cvm/active-profile`;
const PROFILE_ENV = (n) => `${home()}/.cvm/profiles/${n}.env`;
const LABELS = () => `${home()}/.cvm/herdr/pond-profiles.json`;
const FAMILY = { haiku: "#338ced", sonnet: "#e76624", opus: "#00a888" };
const AMBER = "#fbb315";
const ID = /^[a-z0-9][a-z0-9_-]{0,23}$/;

const clone = (x) => JSON.parse(JSON.stringify(x));
const roleName = (r) => ROLES.find((x) => x[0] === r)?.[1] ?? r;
/** One proposal operation, short: what Apply does. */
const opText = (o) => ({
  add: () => `+ “${o.word}”`, rm: () => `− “${o.word}”`, how: () => "new brief line", role: () => `${roleName(o.role)} ${o.n || "removed"}`,
  questions: () => `questions ${o.on ? "on" : "off"}`, off: () => (o.on ? "turn off" : "turn on"), newtag: () => `new #${o.tag}`,
  model: () => `${roleName(o.role)} model → ${shortModel(o.model)} (every tag)`,
}[o.op] ?? (() => o.op))();
/** "just now", "5 min ago", "3 h ago", "2 days ago". */
const ago = (iso) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  return !(s >= 0) ? "" : s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`;
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
const modelColor = (id) => FAMILY[/claude-([a-z]+)-/.exec(String(id ?? ""))?.[1]] ?? "#696a6d";
/** "Haiku", "Opus 4.8", "acme-code-model 1M". */
const shortModel = (id) => {
  const s = String(id ?? "unset"), known = MODELS.find((m) => m[0] === s);
  if (known) return known[1];
  const c = /^claude-([a-z]+)-(\d+)(?:-(\d))?(?:-\d{8})?$/.exec(s);
  if (c) return `${c[1][0].toUpperCase()}${c[1].slice(1)} ${c[2]}${c[3] ? `.${c[3]}` : ""}`;
  return s.replace(/^(claude-|anthropic\/)/, "").replace(/\[1m\]$/i, " 1M");
};

/** A tag as the editor keeps it: the file's own fields, with words, roles, how, questions and off made explicit. */
function editable(raw) {
  return { ...raw, words: (raw.words ?? []).map((w) => String(w).trim().toLowerCase()).filter(Boolean), roles: { ...(raw.roles ?? {}) },
    how: String(raw.how ?? ""), questions: raw.questions === true, off: raw.off === true };
}

/** Which words of which tags `text` matches, as route.js detect() and matches() see it, for the tags that aren't off. */
function detect(text, tags, order) {
  const hits = [], fired = [];
  const asks = text.split("\n").some((l) => /\?$/.test(l.trim()));
  for (const id of order) {
    const t = tags[id];
    if (t.off) continue;
    let first = -1;
    if (t.words.length) {
      const re = new RegExp(`\\b(?:${t.words.map(esc).join("|")})\\b`, "gi");
      for (let m = re.exec(text); m; m = re.exec(text)) { hits.push({ s: m.index, e: m.index + m[0].length, id }); if (first < 0) first = m.index; }
    }
    if (t.questions && asks) { const q = text.search(/[^\n]*\?[ \t]*$/m); if (first < 0 || q < first) first = q; }
    if (first >= 0) fired.push({ id, at: first });
  }
  return { hits, fired: fired.sort((a, b) => a.at - b.at).map((f) => f.id), questions: text.split("\n").filter((l) => /\?$/.test(l.trim())).length };
}

/**
 * route-tags.json with the editor's tags: every other key of the file, and every field of each tag the editor doesn't
 * edit, kept as they were. Roles keep only counts above 0; questions and off appear only when true.
 */
export function serialize(file, cur) {
  // Tags the editor didn't load (an id it doesn't accept) stay as they are: it never deletes one.
  const tags = { ...(file.tags ?? {}) };
  for (const id of cur.order) {
    const b = cur.tags[id], raw = { ...(file.tags?.[id] ?? {}) };
    raw.words = [...b.words];
    raw.roles = Object.fromEntries(ROLES.map(([r]) => [r, b.roles[r] || 0]).filter(([, n]) => n > 0));
    raw.how = b.how;
    if (b.questions) raw.questions = true; else delete raw.questions;
    if (b.off) raw.off = true; else delete raw.off;
    for (const k of ["what", "color", "lead", "effort", "opens", "fields"]) if (raw[k] === undefined && b[k] !== undefined) raw[k] = b[k];
    tags[id] = raw;
  }
  return `${JSON.stringify({ ...file, tags }, null, 2)}\n`;
}

export class TagsEditor {
  constructor(host) {
    this.host = host;
    this.loaded = false; this.error = null; this.note = null;
    this.text = null; this.file = null; this.base = null; this.cur = null; this.baseRoles = null; this.roles = null; this.efforts = {};
    this.sel = null; this.page = 0; this.reviewing = false; this.saving = false; this.adding = false;
    this.profile = null; this.profileLabel = null; this.catalog = null; this.picking = null; this.syncing = false;
    // routed: the shown profile has a gateway (Agent Router's models); chosen: a profile picked above the roles, else
    // cvm's active one; routerRoles / picks / picksText: both stores as last read.
    this.routed = null; this.chosen = null; this.active = null; this.profiles = []; this.labels = {};
    this.routerRoles = {}; this.picks = {}; this.picksText = null;
    const typing = (on) => (_e, cx) => { this.host.typing = on; cx.notify(); };
    this.word = InputState.new({ placeholder: "+ add" });
    this.word.on("submit", (_e, cx) => { this.addWord(this.word.value()); this.word.set_value(""); cx.notify(); });
    this.prompt = TextareaState.new({ placeholder: "Try a prompt…", value: "Mock up two layout variants for the settings screen? The spacing feels off.", rows: 1 });
    this.prompt.set_auto_grow(1, 8);
    this.prompt.on("change", (_e, cx) => cx.notify());
    this.how = TextareaState.new({ placeholder: "What this stage tells the lead to do", rows: 3 });
    this.how.on("change", (_e, cx) => { if (this.tag()) { this.tag().how = this.how.value(); cx.notify(); } });
    this.name = InputState.new({ placeholder: "new tag name" });
    this.name.on("submit", (_e, cx) => { this.create(this.name.value(), cx); });
    this.ask = TextareaState.new({ placeholder: "Describe a change…", rows: 1 });
    this.ask.set_auto_grow(1, 4);
    this.ask.on("submit", (e, cx) => { if (!e?.shift) this.sendAsk(cx); });
    this.ask.on("change", (_e, cx) => cx.notify());
    this.why = null;
    for (const s of [this.word, this.prompt, this.how, this.name, this.ask]) { s.on("focus", typing(true)); s.on("blur", typing(false)); }
  }

  async load(cx) {
    if (checking()) { this.file = { tags: {} }; this.base = { order: [], tags: {} }; this.cur = clone(this.base); this.roles = {}; this.baseRoles = {}; this.loaded = true; return; }
    try {
      const [text, r, picksText] = await Promise.all([readTextFile(TAGS()), exec("python3", ["-I", TOOL(), "roles"], { timeout: 15000 }),
        readTextFile(PICKS()).catch(() => null)]);
      this.picksText = picksText ?? null;
      try { this.picks = JSON.parse(picksText ?? "{}")?.profiles ?? {}; } catch { this.picks = {}; }
      if (text == null) throw new Error("route-tags.json isn't there yet: open the agent chat once and it writes the defaults.");
      const file = JSON.parse(text);
      const order = Object.keys(file.tags ?? {}).filter((id) => ID.test(id));
      const tags = Object.fromEntries(order.map((id) => [id, editable(file.tags[id])]));
      this.text = text; this.file = file; this.base = { order, tags }; this.cur = clone(this.base);
      this.routerRoles = r.code === 0 ? JSON.parse(r.stdout).roles : {};
      this.showRoles();
      if (!this.sel || !tags[this.sel]) this.select(order[0] ?? null);
      this.error = r.code === 0 ? null : "Couldn't read Agent Router's role models.";
    } catch (e) { this.error = String(e?.message ?? e); }
    this.loaded = true;
    cx.notify();
    this.syncProfile(cx, true);
  }

  /**
   * The role models for the shown profile, unsaved picks dropped: Agent Router's when it has a gateway, else
   * route-roles.json's picks for it over the defaults (as full ids, so the chips match).
   */
  showRoles() {
    const own = this.picks?.[this.profile] ?? {};
    this.baseRoles = Object.fromEntries(ROLES.map(([k]) => [k, this.routed
      ? this.routerRoles[k]?.model ?? null
      : ALIASES[familyOf(own[k])] ?? DEFAULT_PICKS[k]]));
    this.roles = clone(this.baseRoles);
    this.efforts = Object.fromEntries(ROLES.map(([k]) => [k, this.routed ? this.routerRoles[k]?.effort ?? null : null]));
    this.picking = null;
  }

  /** A profile's name as the Claude panel labels it. */
  labelOf(name) { return name ? this.labels[name] ?? `${name[0].toUpperCase()}${name.slice(1)}` : null; }

  /** Shows another profile's role models (null: follow cvm's active one again). */
  chooseProfile(name, cx) {
    this.chosen = name === this.active ? null : name;
    this.syncProfile(cx, true);
  }

  /**
   * Reads the shown account (the chosen profile, else cvm's active one) and, when it changed or `force`, whether it has
   * a gateway, its role models and its model list.
   */
  syncProfile(cx, force = false) {
    if (checking() || this.syncing || window()?.visible === false) return;
    this.syncing = true;
    cx.spawn(async (cx) => {
      try {
        let active = null;
        try { active = String((await readTextFile(ACTIVE())) ?? "").trim() || null; } catch {}
        this.active = active;
        const name = this.chosen ?? active;
        if (!force && name === this.profile && this.catalog && !this.catalog.loading) return;
        try { this.labels = JSON.parse((await readTextFile(LABELS())) ?? "{}").labels ?? {}; } catch { this.labels = {}; }
        try {
          this.profiles = (await readdir(`${home()}/.cvm/profiles`)).filter((f) => f.endsWith(".env")).map((f) => f.slice(0, -4)).sort();
        } catch { this.profiles = active ? [active] : []; }
        this.profile = name;
        this.profileLabel = this.labelOf(name);
        const env = name ? await readTextFile(PROFILE_ENV(name)).catch(() => "") : "";
        this.routed = /^\s*(?:export\s+)?ANTHROPIC_BASE_URL\s*=\s*\S/m.test(env ?? "");
        this.showRoles();
        if (!name) { this.catalog = { error: "No Claude account selected" }; return; }
        this.catalog = { profile: name, loading: true };
        cx.notify();
        const r = await exec("python3", ["-I", CTL(), "catalog", name], { timeout: 20000 });
        const d = JSON.parse(r.stdout.trim().split("\n").pop() || "{}");
        this.catalog = d.ok ? { profile: name, source: d.source, list: d.models }
          : { profile: name, error: d.error || (r.code ? "Needs the Claude panel (pond-profiles)" : "No answer") };
      } catch (e) { this.catalog = { profile: this.profile, error: String(e?.message ?? e) }; }
      finally { this.syncing = false; cx.notify(); }
    });
  }

  /**
   * The role picker: quick chips (each family's newest the account has) and the account's whole list. Without a gateway
   * the Agent tool takes only a family, so just the four families.
   */
  modelChoices() {
    if (this.routed === false) return { quick: Object.values(ALIASES), list: null };
    const list = this.catalog?.list?.length ? this.catalog.list : null;
    const quick = list ? FAMILIES.map((f) => list.find((m) => m.id.startsWith(`claude-${f}-`))?.id).filter(Boolean) : MODELS.map(([id]) => id);
    return { quick, list };
  }

  /** What the role models come from, for the heading. */
  modelsNote() {
    const c = this.catalog, who = this.profileLabel;
    if (!c) return "";
    if (c.loading) return `loading ${who}'s models…`;
    if (c.error) return `${c.error}: built-in models`;
    if (this.routed === false) return `${who} · no Agent Router: the lead passes these to the Agent tool`;
    return `Agent Router · ${who}'s models (${c.source === "gateway" ? "gateway" : c.source === "claude.ai" ? "claude.ai" : "built-in list"})`;
  }

  tag() { return this.sel ? this.cur?.tags[this.sel] ?? null : null; }

  select(id) {
    this.sel = id; this.page = 0;
    this.how.set_value(this.cur?.tags[id]?.how ?? "");
  }

  /** j/k on the list. */
  move(d) {
    const order = this.cur?.order ?? [], i = order.indexOf(this.sel);
    if (order.length) this.select(order[Math.max(0, Math.min(order.length - 1, i + d))]);
  }

  addWord(raw) {
    const t = this.tag(), w = String(raw ?? "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!t || !w || t.words.includes(w)) return;
    t.words.push(w);
  }

  create(raw, cx) {
    const id = String(raw ?? "").trim().toLowerCase().replace(/^#/, "");
    if (!ID.test(id)) { this.flash("A tag name is letters, digits, - or _", cx); return; }
    if (this.cur.tags[id]) { this.select(id); this.adding = false; cx.notify(); return; }
    this.cur.tags[id] = editable({ what: "", color: "accent", lead: "sonnet", effort: "medium", opens: "chat", words: [], roles: {}, fields: [], how: "" });
    this.cur.order.push(id);
    this.adding = false; this.name.set_value(""); this.select(id);
    this.host.handle.focus();
    cx.notify();
  }

  /** Shows the name box and gives it the keyboard once it's drawn. */
  startNew(cx) {
    this.adding = true; cx.notify();
    cx.timer.after(30, () => this.name.focus());
  }

  flash(text, cx) { this.note = text; cx.notify(); cx.timer.after(2600, (cx) => { if (this.note === text) { this.note = null; cx.notify(); } }); }

  /** What would change: one row per word, role, line or model, for the review. */
  diff() {
    if (!this.base) return [];
    const rows = [];
    for (const id of this.cur.order) {
      const a = this.base.tags[id], b = this.cur.tags[id];
      if (!a) { rows.push({ where: `#${id}`, text: `new tag · ${b.words.length} word${b.words.length === 1 ? "" : "s"}`, kind: "add" }); continue; }
      for (const w of a.words) if (!b.words.includes(w)) rows.push({ where: `#${id} words`, text: `− "${w}"`, kind: "rm" });
      for (const w of b.words) if (!a.words.includes(w)) rows.push({ where: `#${id} words`, text: `+ "${w}"`, kind: "add" });
      for (const [r] of ROLES) if ((a.roles[r] || 0) !== (b.roles[r] || 0)) rows.push({ where: `#${id} ${r}`, text: `${a.roles[r] || 0} → ${b.roles[r] || 0}`, kind: "edit" });
      if (a.how !== b.how) rows.push({ where: `#${id} line`, text: "rewritten", kind: "edit" });
      if (a.questions !== b.questions) rows.push({ where: `#${id} questions`, text: b.questions ? "on" : "off", kind: "edit" });
      if (a.off !== b.off) rows.push({ where: `#${id}`, text: b.off ? "turned off" : "turned on", kind: b.off ? "rm" : "add" });
    }
    for (const [r, name] of ROLES) if (this.baseRoles?.[r] !== this.roles?.[r]) rows.push({ where: `${name} model`, text: `${shortModel(this.baseRoles[r])} → ${shortModel(this.roles[r])} · every tag on ${this.profileLabel ?? "this account"}`, kind: "edit", role: true });
    return rows;
  }

  discard(cx) {
    this.cur = clone(this.base); this.roles = clone(this.baseRoles); this.reviewing = false;
    if (!this.cur.tags[this.sel]) this.select(this.cur.order[0] ?? null); else this.how.set_value(this.tag().how);
    cx.notify();
  }

  /** Writes the tags (only if the file is still as read) and the role models, then reads both back. */
  save(cx) {
    if (this.saving) return;
    const rows = this.diff();
    if (!rows.length) { this.reviewing = false; cx.notify(); return; }
    this.saving = true; cx.notify();
    cx.spawn(async (cx) => {
      try {
        if (rows.some((r) => !r.role)) {
          const text = serialize(this.file, this.cur);
          try { await writeTextFile(TAGS(), text, this.text); }
          catch { throw new Error("route-tags.json changed since this window read it: read it again (r) and redo the change."); }
          this.text = text;
        }
        const models = Object.fromEntries(ROLES.map(([r]) => [r, this.roles[r]]).filter(([r, m]) => m && m !== this.baseRoles[r]));
        let roleNote = "";
        if (Object.keys(models).length && this.routed) {
          const r = await exec("python3", ["-I", TOOL(), "set-roles", JSON.stringify(models)], { timeout: 15000 });
          if (r.code !== 0) throw new Error((r.stderr || "set-roles failed").trim().split("\n").pop());
          roleNote = " Role models apply to new sessions, or now with /agent-models-apply.";
        } else if (Object.keys(models).length) {
          await this.savePicks(this.profile, Object.fromEntries(ROLES.map(([r]) => [r, familyOf(this.roles[r])]).filter(([, f]) => f)));
          roleNote = ` ${this.profileLabel}'s role models apply to the next routed message.`;
        }
        await this.load(cx);
        this.reviewing = false;
        this.flash(`Saved ${rows.length} change${rows.length === 1 ? "" : "s"}: the chat uses them on the next message.${roleNote}`, cx);
      } catch (e) { this.error = String(e?.message ?? e); this.reviewing = false; }
      finally { this.saving = false; cx.notify(); }
    });
  }

  /** Writes one profile's picks to route-roles.json (only if the file is still as read), keeping everything else in it. */
  async savePicks(profile, roles) {
    if (!profile) throw new Error("No Claude account selected");
    let file = {};
    try { file = JSON.parse(this.picksText ?? "{}") ?? {}; } catch { throw new Error("route-roles.json isn't valid JSON: fix it by hand first."); }
    file.profiles = { ...(file.profiles ?? {}), [profile]: roles };
    const text = `${JSON.stringify(file, null, 2)}\n`;
    try { await writeTextFile(PICKS(), text, this.picksText ?? undefined); }
    catch { throw new Error("route-roles.json changed since this window read it: read it again (r) and redo the change."); }
    this.picksText = text;
  }

  /** From the suggestion log: words dismissed at least as often as kept (two times or more), as one change each. */
  suggestions(stats) {
    const t = this.tag();
    if (!t) return [];
    const words = stats?.[this.sel] ?? {};
    const out = [];
    for (const w of t.words) {
      const x = words[w];
      if (x && x.suggested >= 2 && x.dismissed * 2 >= x.suggested) out.push({ id: `log-rm-${this.sel}-${w}`, tag: this.sel, source: "log", title: `Drop “${w}”`,
        evidence: `Dismissed ${x.dismissed} of the ${x.suggested} times it brought #${this.sel} up.`, ops: [{ op: "rm", tag: this.sel, word: w }] });
    }
    const all = Object.values(words).reduce((a, x) => ({ s: a.s + x.suggested, d: a.d + x.dismissed, k: a.k + x.accepted }), { s: 0, d: 0, k: 0 });
    if (!t.off && all.s >= 5 && all.k === 0 && all.d >= 3) out.push({ id: `log-off-${this.sel}`, tag: this.sel, source: "log", title: `Turn #${this.sel} off`,
      evidence: `It came up ${all.s} times and was never accepted.`, ops: [{ op: "off", tag: this.sel, on: true }] });
    return out;
  }

  /** What there is to change in the shown tag: Claude's answer to a change asked here, its last review, the log's rules. */
  proposals(data) {
    const change = data?.coach?.change, tune = data?.coach?.tune;
    const mine = (c, source) => (c?.state === "done" ? c.proposals.filter((p) => p.tag === this.sel).map((p) => ({ ...p, source, stale: c.stale })) : []);
    const seen = new Set(), out = [];
    for (const p of [...(change?.tag === this.sel ? mine(change, "asked") : []), ...mine(tune, "claude"), ...this.suggestions(data?.wordStats)]) {
      const key = JSON.stringify(p.ops);
      if (!seen.has(key)) { seen.add(key); out.push(p); }
    }
    return out;
  }

  /** Whether the editor already says what an operation would make it say. */
  holds(o) {
    if (o.op === "model") return this.roles?.[o.role] === o.model;
    if (o.op === "newtag") return Boolean(this.cur?.tags[o.tag]);
    const t = this.cur?.tags[o.tag];
    if (!t) return false;
    if (o.op === "add") return t.words.includes(o.word);
    if (o.op === "rm") return !t.words.includes(o.word);
    if (o.op === "how") return t.how === o.text;
    if (o.op === "role") return (t.roles[o.role] || 0) === o.n;
    return t[o.op] === o.on;
  }

  applied(p) { return p.ops.every((o) => this.holds(o)); }

  /** Makes a proposal's changes in the editor, unsaved: the review shows them with the rest. */
  apply(p, cx) {
    for (const o of p.ops) {
      if (o.op === "model") { this.roles[o.role] = o.model; continue; }
      if (o.op === "newtag") {
        if (!this.cur.tags[o.tag]) {
          this.cur.tags[o.tag] = editable({ what: o.what, color: "accent", lead: "sonnet", effort: "medium", opens: "chat", words: o.words, roles: o.roles, fields: [], how: o.how });
          this.cur.order.push(o.tag);
        }
        continue;
      }
      const t = this.cur.tags[o.tag];
      if (!t) continue;
      if (o.op === "add" && !t.words.includes(o.word)) t.words.push(o.word);
      if (o.op === "rm") t.words = t.words.filter((w) => w !== o.word);
      if (o.op === "how") t.how = o.text;
      if (o.op === "role") { if (o.n > 0) t.roles[o.role] = o.n; else delete t.roles[o.role]; }
      if (o.op === "questions" || o.op === "off") t[o.op] = o.on;
    }
    if (this.cur.tags[p.tag] && p.tag !== this.sel) this.select(p.tag);
    else if (this.tag()) this.how.set_value(this.tag().how);
    this.flash("Applied here: Review & save keeps it", cx);
  }

  sendAsk(cx) {
    const text = this.ask.value().trim();
    if (!text || !this.sel || this.host.coachBusy("change")) return;
    this.host.askCoach("change", { tag: this.sel, text }, cx);
    this.ask.set_value(""); this.page = 0; this.ask.blur(); this.host.handle.focus();
    cx.notify();
  }

  // ---- Drawing ------------------------------------------------------------------------------------------------

  card(t) { return v_flex().flex_none().px(12).py(10).rounded(11).border_1().border_color(t.border).bg(t.background); }

  heading(t, title, note) {
    return h_flex().gap(8).items_center().child(div().text_size(12).font_semibold().child(title))
      .when(Boolean(note), (el) => el.child(div().min_w(0).truncate().text_size(11).text_color(t.muted).child(note)));
  }

  list(t, data) {
    const routes = Object.fromEntries((data?.tags ?? []).map((g) => [g.id, g]));
    return v_flex().w(164).flex_none().min_h(0).border_r_1().border_color(t.border)
      .child(v_flex().id("tag-list").flex_1().min_h(0).p(6).gap(1).overflow_y_scrollbar()
        .children(this.cur.order.map((id) => {
          const g = this.cur.tags[id], on = id === this.sel, r = routes[id], ran = r ? r.hit + r.partial + r.miss : 0;
          const noisy = r && r.suggested >= 4 && r.dismissed * 2 >= r.suggested;
          return h_flex().id(`tags-${id}`).h(32).px(9).gap(8).items_center().rounded(8).cursor_pointer()
            .when(on, (el) => el.bg(t.raised)).hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => { this.select(id); cx.notify(); })
            .child(div().size(7).rounded(4).flex_none().bg(g.off ? t.dim : t.accent))
            .child(div().flex_1().min_w(0).truncate().font_family(MONO).text_size(12).font_medium()
              .text_color(g.off ? t.dim : t.foreground).child(`#${id}`))
            .when(noisy, (el) => el.child(svg(ICON("alert")).size(11).flex_none().text_color(AMBER)))
            .child(div().flex_none().font_family(MONO).text_size(10.5).text_color(t.dim)
              .child(g.off ? "off" : !this.base.tags[id] ? "new" : ran ? `${Math.round((100 * r.hit) / ran)}%` : "—"));
        })))
      .child(this.adding
        ? h_flex().flex_none().h(40).px(8).gap(6).items_center().border_t_1().border_color(t.border)
          .child(Input.new(this.name).flex_1().h(28).px(8).rounded(7).border_1().border_color(t.accent).bg(t.background).text_size(12))
        : h_flex().id("tags-new").flex_none().h(38).px(14).gap(7).items_center().border_t_1().border_color(t.border).cursor_pointer()
          .text_size(12).font_medium().text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click((_e, cx) => { this.startNew(cx); })
          .child(svg(ICON("plus")).size(12)).child("New tag"));
  }

  words(t, stats) {
    const g = this.tag(), st = stats?.[this.sel] ?? {}, base = this.base.tags[this.sel]?.words ?? [];
    return this.card(t).gap(8)
      .child(this.heading(t, "Trigger words", "suggested · dismissed, in this range"))
      .child(h_flex().flex_wrap().gap(6).items_center()
        .children(g.words.map((w) => {
          const x = st[w], added = !base.includes(w), noisy = x && x.suggested >= 2 && x.dismissed * 2 >= x.suggested;
          const stat = added ? "new" : !x ? "0" : x.dismissed ? `${x.suggested} · ${x.dismissed}✕` : String(x.suggested);
          return h_flex().id(`word-${w}`).h(24).pl(8).pr(3).gap(5).items_center().rounded(7).border_1()
            .border_color(added ? "#0aac2366" : noisy ? `${AMBER}66` : t.border).bg(added ? "#0aac231a" : noisy ? `${AMBER}14` : t.popover)
            .text_size(12).text_color(x || added ? t.foreground : t.muted)
            .child(w).child(div().font_family(MONO).text_size(10.5).text_color(t.muted).child(stat))
            .child(div().id(`word-${w}-x`).size(16).flex().items_center().justify_center().rounded(4).cursor_pointer().opacity(0.6)
              .hover((s) => s.opacity(1).bg(t.hover)).tooltip(`Remove “${w}”`)
              .on_click((_e, cx) => { g.words = g.words.filter((v) => v !== w); cx.notify(); })
              .child(svg(ICON("x")).size(9)));
        }))
        .child(Input.new(this.word).w(96).h(24).px(8).rounded(7).border_1().border_color(t.input).bg(t.background).text_size(12)))
      .child(h_flex().id("questions").h(22).gap(7).items_center().cursor_pointer().text_size(11.5).text_color(t.muted)
        .on_click((_e, cx) => { g.questions = !g.questions; cx.notify(); })
        .child(div().size(13).rounded(4).border_1().border_color(g.questions ? t.accent : t.input).bg(g.questions ? t.accent : "#00000000")
          .when(g.questions, (el) => el.flex().items_center().justify_center().child(svg(ICON("check")).size(9).text_color(t.accent_foreground))))
        .child("Also fires on lines ending in ?, one scout each"));
  }

  stage(t) {
    const g = this.tag();
    const used = ROLES.filter(([r]) => (g.roles[r] || 0) > 0), unused = ROLES.filter(([r]) => !(g.roles[r] || 0));
    const who = used.map(([r]) => `${g.roles[r] > 1 && !ONCE.has(r) ? `${g.roles[r]} × ` : ""}${TYPE[r]} (${this.roles[r] ?? "unset"}${this.efforts[r] ? ` · ${this.efforts[r]}` : ""})`);
    const line = `#${this.sel}: ${who.length ? `you + ${who.join(", ")}` : "you"}`;
    return this.card(t).gap(6)
      .child(this.heading(t, "What the lead gets", `a role's model is shared by every tag${this.catalog ? ` · ${this.modelsNote()}` : ""}`))
      .when(this.profiles.length > 1, (el) => el.child(this.profilePicker(t)))
      .children(used.map(([r, name, does]) => {
        const n = g.roles[r], max = ONCE.has(r) ? 1 : 8, cur = this.roles[r];
        const { quick, list } = this.modelChoices();
        const options = cur && !quick.includes(cur) ? [...quick, cur] : quick;
        const entry = (id) => list?.find((m) => m.id === id);
        const missing = (id) => Boolean(list) && !entry(id);
        // A catalog name for picks off the quick chips ("Acme Code Model 1M"); the short form otherwise.
        const label = (id) => (!quick.includes(id) && entry(id) ? entry(id).name.replace(/^Claude /, "").replace(/\s*\(1M context\)$/i, " 1M") : shortModel(id));
        const row = h_flex().h(30).gap(10).items_center()
          .child(div().w(66).flex_none().text_size(12).font_semibold().tooltip(does).child(name))
          .child(h_flex().flex_none().h(24).px(2).gap(2).items_center().rounded(7).border_1().border_color(t.border)
            .child(div().id(`role-${r}-dec`).size(20).flex().items_center().justify_center().rounded(5).cursor_pointer().text_color(t.muted)
              .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip(n === 1 ? `Take ${name.toLowerCase()} off #${this.sel}` : `Fewer`)
              .on_click((_e, cx) => { g.roles[r] = Math.max(0, n - 1); cx.notify(); }).child("−"))
            .child(div().min_w(14).text_center().font_family(MONO).text_size(12).child(String(n)))
            .child(div().id(`role-${r}-inc`).size(20).flex().items_center().justify_center().rounded(5).cursor_pointer().text_color(t.muted)
              .when(n >= max, (el) => el.opacity(0.35)).hover((s) => s.bg(t.hover).text_color(t.foreground))
              .on_click((_e, cx) => { g.roles[r] = Math.min(max, n + 1); cx.notify(); }).child("+")))
          .child(h_flex().flex_none().min_w(0).h(24).p(2).gap(2).rounded(7).border_1().border_color(t.border).bg(t.popover)
            .children(options.map((id, i) => h_flex().id(`role-${r}-m${i}`).h_full().px(7).gap(5).items_center().rounded(5).cursor_pointer()
              .text_size(11).font_medium().text_color(cur === id ? t.foreground : t.muted)
              .when(cur === id, (el) => el.bg(t.raised)).hover((s) => s.text_color(t.foreground))
              .tooltip(missing(id) ? `${id} isn't one of ${this.profileLabel}'s models` : `${name}: ${id} (every tag)`)
              .on_click((_e, cx) => { this.roles[r] = id; this.picking = null; cx.notify(); })
              .child(div().size(7).rounded(2).bg(missing(id) ? AMBER : modelColor(id))).child(label(id))))
            .when(Boolean(list) && list.length > quick.length, (el) => el.child(h_flex().id(`role-${r}-more`).h_full().px(7).items_center().rounded(5).cursor_pointer()
              .text_size(11).font_medium().text_color(this.picking === r ? t.foreground : t.muted).when(this.picking === r, (el) => el.bg(t.raised))
              .hover((s) => s.text_color(t.foreground)).tooltip(`All of ${this.profileLabel}'s models`)
              .on_click((_e, cx) => { this.picking = this.picking === r ? null : r; cx.notify(); })
              .child(this.picking === r ? "Less" : "More…"))));
        if (this.picking !== r || !list) return row;
        return v_flex().gap(4).child(row)
          // The list scrolls on its own; the wrapper then stops the wheel so tag-edit behind stays put.
          .child(v_flex().id(`models-wrap-${r}`).ml(76).flex_none().on_scroll_wheel((_e, cx) => cx.stop_propagation())
            .child(v_flex().id(`models-${r}`).flex_none().h(Math.min(220, 30 + list.length * 27)).overflow_y_scrollbar().p(4).gap(1).rounded(8).border_1().border_color(t.border).bg(t.popover)
            .child(div().px(8).py(3).text_size(10.5).text_color(t.muted).child(this.modelsNote()))
            .children(list.map((m, i) => h_flex().id(`m-${r}-${i}`).h(26).px(8).gap(8).flex_none().items_center().rounded(5).cursor_pointer()
              .bg(m.id === cur ? t.selected : t.popover).hover((s) => s.bg(t.hover))
              .on_click((_e, cx) => { this.roles[r] = m.id; this.picking = null; cx.notify(); })
              .child(div().size(7).rounded(2).flex_none().bg(modelColor(m.id)))
              .child(div().flex_1().min_w(0).truncate().text_size(12).child(m.name))
              .child(div().flex_none().font_family(MONO).text_size(10.5).text_color(t.muted).child(m.id))))));
      }))
      .when(unused.length > 0, (el) => el.child(h_flex().h(26).gap(6).items_center()
        .children(unused.map(([r, name]) => div().id(`role-${r}-add`).h(22).px(8).flex().items_center().rounded(6).border_1().border_dashed()
          .border_color(t.input).cursor_pointer().text_size(11).font_medium().text_color(t.muted).hover((s) => s.text_color(t.foreground).bg(t.hover))
          .on_click((_e, cx) => { g.roles[r] = 1; cx.notify(); }).child(`+ ${name}`)))))
      .child(Textarea.new(this.how).w_full().h(72).mt(2).px(10).py(7).rounded(8).border_1().border_color(t.input).bg(t.popover).text_size(12.5).text_color(t.foreground))
      .child(div().whitespace_normal().font_family(MONO).text_size(10.5).text_color(t.muted).child(line));
  }

  /** Which Claude account's role models show: one chip per cvm profile, the active one marked. */
  profilePicker(t) {
    return h_flex().h(26).gap(8).items_center()
      .child(div().w(66).flex_none().text_size(11).text_color(t.muted).child("Models for"))
      .child(h_flex().flex_none().h(24).p(2).gap(2).rounded(7).border_1().border_color(t.border).bg(t.popover)
        .children(this.profiles.map((n) => h_flex().id(`profile-${n}`).h_full().px(8).gap(5).items_center().rounded(5).cursor_pointer()
          .text_size(11).font_medium().text_color(n === this.profile ? t.foreground : t.muted)
          .when(n === this.profile, (el) => el.bg(t.raised)).hover((s) => s.text_color(t.foreground))
          .tooltip(`${this.labelOf(n)}${n === this.active ? " (active)" : ""}: unsaved model picks are dropped when you switch`)
          .on_click((_e, cx) => this.chooseProfile(n, cx))
          .child(this.labelOf(n))
          .when(n === this.active, (el) => el.child(div().size(5).rounded(3).bg(t.accent))))));
  }

  tryIt(t) {
    const text = this.prompt.value();
    const { hits, fired, questions } = detect(text, this.cur.tags, this.cur.order);
    // What in the prompt made each tag fire: its trigger words as typed, once each.
    const matched = Object.fromEntries(fired.map((id) => [id, [...new Set(hits.filter((h) => h.id === id).map((h) => text.slice(h.s, h.e).toLowerCase()))]]));
    const counts = {};
    const asks = fired.some((id) => this.cur.tags[id].questions);
    for (const id of fired) {
      const g = this.cur.tags[id];
      for (const [r] of ROLES) {
        let n = g.roles[r] || 0;
        if (g.questions && r === "scout" && questions) n = questions;
        if (g.locate && r === "scout" && asks) n = 0;
        if (n) counts[r] = ONCE.has(r) ? 1 : r === "scout" ? (counts[r] || 0) + n : Math.max(counts[r] || 0, n);
      }
    }
    const plan = ROLES.filter(([r]) => counts[r]).map(([r, name]) => `${counts[r]} ${name.toLowerCase()} ${shortModel(this.roles[r])}`).join(" · ");
    return v_flex().flex_none().p(12).gap(8).border_b_1().border_color(t.border)
      .child(div().text_size(12.5).font_semibold().child("Try a prompt"))
      .child(Textarea.new(this.prompt).w_full().px(10).py(7).rounded(8).border_1().border_color(t.input).bg(t.background).text_size(12.5).text_color(t.foreground))
      .child(div().text_size(11.5).text_color(t.muted).child(fired.length ? "Fires" : "Fires nothing: a plain message"))
      .children(fired.map((id) => h_flex().id(`try-${id}`).gap(8).items_start()
        .child(div().flex_none().h(20).px(7).flex().items_center().rounded(6).bg(t.raised).font_family(MONO).text_size(11).text_color(t.foreground).child(`#${id}`))
        .child(div().flex_1().min_w(0).pt(2).whitespace_normal().text_size(11.5).text_color(t.foreground)
          .child(matched[id].length ? matched[id].join(" · ") : "a line ending in ?"))))
      .when(Boolean(plan), (el) => el.child(div().whitespace_normal().font_family(MONO).text_size(10.5).text_color(t.muted).child(`→ ${plan}`)));
  }

  /** Tune with Claude: the shown tag's proposals one at a time (Apply, Why?), where they came from, and a box to ask for a change. */
  coach(t, data) {
    const host = this.host, tune = data?.coach?.tune, change = data?.coach?.change;
    const list = this.proposals(data), n = list.length, i = n ? ((this.page % n) + n) % n : 0, p = list[i];
    const busy = host.coachBusy("tune"), asking = host.coachBusy("change");
    const others = tune?.state === "done" ? [...new Set(tune.proposals.map((x) => x.tag).filter((id) => id !== this.sel && this.cur.tags[id]))] : [];
    const said = change?.tag === this.sel && change.id !== this.hidChange && (change.state === "failed" || (change.state === "done" && change.answer)) ? change : null;
    const box = () => v_flex().flex_none().p(10).gap(5).rounded(9).border_1().border_color(t.border).bg(t.popover);
    const ghost = (id, label, go) => div().id(id).flex_none().h(24).px(9).flex().items_center().rounded(7).border_1().border_color(t.input)
      .cursor_pointer().text_size(11.5).font_medium().hover((s) => s.bg(t.hover)).on_click((_e, cx) => go(cx)).child(label);
    const solid = (id, label, go) => div().id(id).flex_none().h(24).px(10).flex().items_center().rounded(7).cursor_pointer()
      .bg(t.accent).text_color(t.accent_foreground).text_size(11.5).font_semibold().hover((s) => s.opacity(0.88)).on_click((_e, cx) => go(cx)).child(label);
    const spinner = (text) => h_flex().gap(8).items_center().text_size(11.5).text_color(t.muted)
      .child(svg(ICON("spinner")).size(13).flex_none().text_color(t.accent).spin(900)).child(div().flex_1().min_w(0).whitespace_normal().child(text));
    const tune0 = (cx) => { host.askCoach("tune", {}, cx); this.page = 0; };
    let body;
    if (p) {
      const done = this.applied(p), open = this.why === p.id, line = p.ops.find((o) => o.op === "how");
      body = box()
        .child(div().text_size(10.5).text_color(t.muted).child(`${p.source === "log" ? "From the suggestion log" : p.source === "asked" ? "From your request" : "Claude"}${p.stale ? " · older than the data" : ""}`))
        .child(div().whitespace_normal().text_size(12.5).font_semibold().child(p.title))
        .child(div().whitespace_normal().text_size(11.5).text_color(t.muted).child(p.evidence))
        .child(div().whitespace_normal().font_family(MONO).text_size(10.5).text_color(t.foreground).child(p.ops.map(opText).join(" · ")))
        .when(open && Boolean(p.why), (el) => el.child(div().whitespace_normal().pt(2).text_size(11.5).child(p.why)))
        .when(open && Boolean(line), (el) => el.child(div().whitespace_normal().p(7).rounded(6).bg(t.background).font_family(MONO).text_size(10.5).text_color(t.muted).child(line.text)))
        .child(h_flex().pt(3).gap(6)
          .child(done
            ? div().flex_none().h(24).px(10).flex().items_center().gap(5).rounded(7).bg("#0aac2333").text_color("#bad5a2").text_size(11.5).font_semibold()
              .child(svg(ICON("check")).size(11).text_color("#bad5a2")).child("Applied")
            : solid("coach-apply", "Apply", (cx) => this.apply(p, cx)))
          .when(Boolean(p.why) || Boolean(line), (el) => el.child(ghost("coach-why", open ? "Hide" : "Why?", (cx) => { this.why = open ? null : p.id; cx.notify(); }))));
    } else if (busy) {
      body = box().child(spinner("Claude is reading the routes and the suggestion log…"));
    } else if (tune?.state === "done") {
      body = box().child(div().whitespace_normal().text_size(11.5).text_color(t.muted)
          .child(`Nothing for #${this.sel}${tune.headline ? `. Claude: ${tune.headline}` : "."}`))
        .when(others.length > 0, (el) => el.child(h_flex().flex_wrap().gap(5).pt(2).children(others.map((id) => ghost(`coach-go-${id}`, `#${id}`, (cx) => { this.select(id); cx.notify(); })))));
    } else {
      body = box()
        .child(div().whitespace_normal().text_size(11.5).text_color(t.muted)
          .child("Claude reads your routes and the suggestion log and drafts changes here. Nothing changes until you save."))
        .when(tune?.state === "failed", (el) => el.child(div().whitespace_normal().text_size(11.5).text_color("#f0a5ad").child(`Last try: ${tune.error}`)))
        .child(h_flex().pt(3).child(solid("coach-tune", "Ask Claude", tune0)));
    }
    return v_flex().flex_1().min_h(0).p(12).gap(8)
      .child(h_flex().flex_none().gap(8).items_center()
        .child(div().text_size(12.5).font_semibold().child("Tune with Claude"))
        .child(div().flex_1())
        .when(n > 1, (el) => el.child(div().font_family(MONO).text_size(11).text_color(t.muted).child(`${i + 1}/${n}`))
          .child(div().id("coach-prev").size(22).flex().items_center().justify_center().rounded(6).cursor_pointer().hover((st) => st.bg(t.hover))
            .on_click((_e, cx) => { this.page = i - 1; this.why = null; cx.notify(); }).child(svg(ICON("arrow-left")).size(11).text_color(t.muted)))
          .child(div().id("coach-next").size(22).flex().items_center().justify_center().rounded(6).cursor_pointer().hover((st) => st.bg(t.hover))
            .on_click((_e, cx) => { this.page = i + 1; this.why = null; cx.notify(); }).child(svg(ICON("arrow-right")).size(11).text_color(t.muted)))))
      .child(v_flex().id("coach-body").flex_1().min_h(0).gap(8).overflow_y_scrollbar()
        .when(Boolean(said), (el) => el.child(box()
          .child(h_flex().gap(6).items_start()
            .child(div().flex_1().min_w(0).whitespace_normal().text_size(11).text_color(t.muted).child(`You asked: “${said.text}”`))
            .child(div().id("coach-said-x").size(18).flex_none().flex().items_center().justify_center().rounded(5).cursor_pointer().hover((s) => s.bg(t.hover))
              .on_click((_e, cx) => { this.hidChange = said.id; cx.notify(); }).child(svg(ICON("x")).size(10).text_color(t.muted))))
          .child(div().whitespace_normal().text_size(11.5).text_color(said.state === "failed" ? "#f0a5ad" : t.foreground).child(said.state === "failed" ? said.error : said.answer))))
        .child(body)
        .when(tune?.state === "done" && !busy, (el) => el.child(h_flex().flex_none().gap(6).items_center().text_size(10.5).text_color(t.muted)
          .child(div().flex_1().min_w(0).truncate().child(`${tune.model ?? "Claude"} · ${tune.profile ?? "claude"} · ${ago(tune.at)}${tune.stale ? " · new data since" : ""}`))
          .child(div().id("coach-again").flex_none().px(6).h(20).flex().items_center().rounded(5).cursor_pointer().text_color(tune.stale ? t.accent : t.muted)
            .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click((_e, cx) => tune0(cx)).child("Ask again")))))
      .child(h_flex().flex_none().gap(6).items_end()
        .child(Textarea.new(this.ask).flex_1().min_w(0).px(9).py(6).rounded(8).border_1().border_color(t.input).bg(t.background).text_size(12).text_color(t.foreground))
        .child(asking
          ? div().size(30).flex_none().flex().items_center().justify_center().child(svg(ICON("spinner")).size(14).text_color(t.accent).spin(900))
          : div().id("coach-send").size(30).flex_none().flex().items_center().justify_center().rounded(8).cursor_pointer()
            .bg(this.ask.value().trim() ? t.accent : t.raised).hover((s) => s.opacity(0.88))
            .tooltip(`Ask Claude for a change to #${this.sel}`).on_click((_e, cx) => this.sendAsk(cx))
            .child(svg(ICON("arrow-right")).size(13).text_color(this.ask.value().trim() ? t.accent_foreground : t.muted))));
  }

  saveBar(t) {
    const rows = this.diff();
    return h_flex().flex_none().h(44).px(14).gap(10).items_center().border_t_1().border_color(t.border)
      .child(div().flex_1().min_w(0).truncate().text_size(11.5)
        .text_color(this.error ? "#f0a5ad" : this.note ? "#bad5a2" : rows.length ? "#ead2a1" : t.muted)
        .child(this.error ?? this.note ?? (rows.length ? `${rows.length} unsaved change${rows.length === 1 ? "" : "s"}` : "Saved as shown")))
      .child(div().id("tags-discard").h(30).px(11).flex().items_center().rounded(8).border_1().border_color(t.input).cursor_pointer()
        .text_size(12).font_medium().when(!rows.length, (el) => el.opacity(0.4)).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { if (rows.length) this.discard(cx); }).child("Discard"))
      .child(div().id("tags-review").h(30).px(12).flex().items_center().rounded(8).cursor_pointer().bg(t.accent).text_color(t.accent_foreground)
        .text_size(12).font_semibold().when(!rows.length, (el) => el.opacity(0.4)).hover((s) => s.opacity(rows.length ? 0.88 : 0.4))
        .on_click((_e, cx) => { if (rows.length) { this.reviewing = true; cx.notify(); } }).child("Review & save"));
  }

  review(t) {
    const rows = this.diff(), color = { add: "#bad5a2", rm: "#f0a5ad", edit: "#ead2a1" };
    const roles = rows.some((r) => r.role);
    return div().id("review-scrim").absolute().inset_0().bg("#00000066").flex().items_end().justify_center().p(16)
      .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); this.reviewing = false; cx.notify(); })
      .child(v_flex().id("review").w(560).max_h(420).rounded(12).border_1().border_color(t.input).bg(t.raised).shadow_lg().overflow_hidden()
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .child(h_flex().flex_none().h(40).px(14).gap(8).items_center().border_b_1().border_color(t.border)
          .child(div().text_size(13).font_semibold().child(`Review ${rows.length} change${rows.length === 1 ? "" : "s"}`))
          .child(div().text_size(11.5).text_color(t.muted).child("the chat uses them on the next message")))
        .child(v_flex().id("review-rows").flex_1().min_h(0).px(14).py(8).overflow_y_scrollbar()
          .children(rows.map((r, i) => h_flex().id(`review-${i}`).h(22).gap(10).items_center().font_family(MONO).text_size(11.5)
            .child(div().w(160).flex_none().truncate().text_color(t.muted).child(r.where))
            .child(div().flex_1().min_w(0).truncate().text_color(color[r.kind]).child(r.text)))))
        .child(h_flex().flex_none().h(48).px(14).gap(8).items_center().border_t_1().border_color(t.border)
          .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.muted)
            .child(!roles ? "Written to route-tags.json" : this.routed ? "Role models go to Agent Router: new sessions, or /agent-models-apply"
              : `${this.profileLabel}'s role models go to route-roles.json: the next routed message`))
          .child(div().id("review-back").h(30).px(12).flex().items_center().rounded(8).border_1().border_color(t.input).cursor_pointer()
            .text_size(12).font_medium().hover((s) => s.bg(t.hover)).on_click((_e, cx) => { this.reviewing = false; cx.notify(); }).child("Back"))
          .child(div().id("review-save").h(30).px(14).flex().items_center().rounded(8).cursor_pointer().bg(t.accent).text_color(t.accent_foreground)
            .text_size(12).font_semibold().hover((s) => s.opacity(0.88)).on_click((_e, cx) => this.save(cx))
            .child(this.saving ? "Saving…" : "Save"))));
  }

  render(t, data) {
    if (!this.loaded) return v_flex().flex_1().items_center().justify_center().text_size(12.5).text_color(t.muted).child("Reading route-tags.json…");
    if (!this.cur?.order.length) return v_flex().flex_1().items_center().justify_center().p(24).text_size(12.5).text_color(t.muted)
      .child(this.error ?? "No tags yet.");
    const g = this.tag(), stats = data?.wordStats ?? {}, routes = (data?.tags ?? []).find((x) => x.id === this.sel);
    const ran = routes ? routes.hit + routes.partial + routes.miss : 0;
    return v_flex().flex_1().min_h(0).relative()
      .child(h_flex().flex_1().min_h(0).items_stretch()
        .child(this.list(t, data))
        .child(v_flex().id("tag-edit").flex_1().min_w(0).min_h(0).px(16).py(14).gap(10).overflow_y_scrollbar()
          .child(h_flex().flex_none().h(26).gap(10).items_center()
            .child(div().h(24).px(9).flex().items_center().rounded(7).border_1().border_color(t.input).bg(t.raised)
              .font_family(MONO).text_size(12.5).font_semibold().child(`#${this.sel}`))
            .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(t.muted).child(g.what || "no description"))
            .child(div().flex_none().text_size(11.5).text_color(t.muted).child(routes?.routes ? `${routes.routes} routes · ${ran ? Math.round((100 * routes.hit) / ran) : 0}% hit` : "no routes yet"))
            .child(div().id("tag-off").flex_none().h(24).px(8).flex().items_center().rounded(7).border_1().border_color(t.input).cursor_pointer()
              .text_size(11.5).font_medium().text_color(g.off ? AMBER : t.muted).hover((s) => s.bg(t.hover))
              .tooltip(g.off ? "Off: never suggested. Click to turn it back on" : "Stop suggesting this tag")
              .on_click((_e, cx) => { g.off = !g.off; cx.notify(); }).child(g.off ? "Off" : "On")))
          .child(this.words(t, stats))
          .child(this.stage(t)))
        .child(v_flex().w(this.host.side(262, 0.28, 380)).flex_none().min_h(0).border_l_1().border_color(t.border).bg(t.background)
          .child(this.tryIt(t))
          .child(this.coach(t, data))))
      .child(this.saveBar(t))
      .when(this.reviewing, (el) => el.child(this.review(t)));
  }
}
