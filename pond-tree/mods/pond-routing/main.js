// Routing: how routed briefs land, from the route telemetry (mods/agent-chat/model/route_telemetry.py, which keeps
// route-telemetry.sqlite). Overview: the headline numbers, verdicts per day, each tag, what kept routes from a hit and a
// few insights; Routes: each route, its timeline, its subagents and what they spent. A tag, a miss reason or an insight
// opens the routes behind it; Tags (tags.js): each tag's words, roles and brief line, edited and saved. Opened from the
// Pond footer's route button (pond-chrome) or the palette.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle, TextareaState, Textarea } from "gpui-base";
import { keybar, keysCard } from "./keybar.js";
import { TagsEditor } from "./tags.js";
import { exec, appHome, theme, props, closeOverlay, run, terminals, setShared, checking, notify, settings } from "herdr";

const ICON = (n) => `mods/pond-routing/icons/${n}.svg`;
const TOOL = () => `${appHome()}/mods/agent-chat/model/route_telemetry.py`;
const MONO = "JetBrains Mono";
// Verdicts wear the fixed status colours, always with an icon and a word.
const STATUS = { hit: "#0aac23", partial: "#fbb315", miss: "#dc3c3d" };
const VERDICT = { hit: ["check", "Hit"], partial: ["minus", "Partial"], miss: ["x", "Miss"] };
// Subagent models, one hue each (validated as a set against the dark surfaces).
const FAMILY = { haiku: "#338ced", sonnet: "#e76624", opus: "#00a888" };
const RANGES = [["7d", 7], ["30d", 30], ["All", 0]];
const FILTERS = [["all", "All"], ["hit", "Hits"], ["partial", "Partial"], ["miss", "Misses"]];
const STEPS = ["Brief in", "Skill", "Dispatched", "All back", "Done"];
const LIVE_MS = 4000, IDLE_MS = 30000;

const modelColor = (id) => FAMILY[/claude-([a-z]+)-/.exec(String(id ?? ""))?.[1]] ?? "#696a6d";
const modelName = (id) => {
  const m = /^claude-([a-z]+)-(\d+)-(\d+)/.exec(String(id ?? ""));
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}.${m[3]}` : String(id ?? "");
};
const tok = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k` : String(Math.round(n || 0)));
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}` : "—");
const dur = (s) => (s == null ? "" : s < 60 ? `${Math.max(0, Math.round(s))}s` : `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, "0")}s`);
// Dates by hand: this runtime's toLocaleDateString ignores its format options.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const two = (n) => String(n).padStart(2, "0");
const dayLabel = (key) => { const d = new Date(`${key}T12:00:00`); return Number.isNaN(d.getTime()) ? "" : `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const stamp = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getDate()} ${MONTHS[d.getMonth()]} ${two(d.getHours())}:${two(d.getMinutes())}`;
};
const plain = (s) => String(s ?? "").replace(/\*\*|`/g, "").replace(/^#+\s*/gm, "");

export default class Routing extends View {
  init(_props, cx) {
    this.data = null; this.error = null; this.loading = false; this.at = 0;
    this.tab = "overview"; this.days = 30; this.hoverDay = -1; this.tagAt = 0; this.w = 880;
    this.filter = { verdict: "all", tag: null, kind: null }; this.sel = null; this.routeAt = 0;
    this.keysOpen = false; this.flash = null; this.receiptOpen = false; this.typing = false; this.closeAsked = 0;
    // Claude coach requests under way, by mode (tune, change, ask); the database also says so after a reopen.
    this.coachRun = {}; this.hidAsk = null;
    this.question = TextareaState.new({ placeholder: "Ask about your routes…", rows: 1 });
    this.question.set_auto_grow(1, 3);
    this.question.on("submit", (e, cx) => { if (!e?.shift) this.sendQuestion(cx); });
    this.question.on("change", (_e, cx) => cx.notify());
    this.question.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });
    this.question.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    this.list = ScrollHandle.new();
    this.handle = cx.focus_handle();
    this.tags = new TagsEditor(this);
    this.handle.focus();
    cx.timer.after(60, () => this.handle.focus());
    // The footer button counts routes since this moment as new.
    if (!checking()) setShared("routing.seenAt", new Date().toISOString());
    if (checking()) { this.data = { kpis: {}, daily: [], tags: [], issues: [], routes: [], insights: [] }; this.tags.load(cx); return; }
    this.load(cx);
    cx.spawn(async (cx) => this.tags.load(cx));
    cx.timer.every(3000, (cx) => this.tags.syncProfile(cx)); // a Claude account switch changes the role pickers' models
    cx.timer.every(2000, (cx) => {
      const live = (this.data?.kpis?.running ?? 0) > 0 || Object.values(this.data?.coach ?? {}).some((c) => c?.state === "running");
      if (Date.now() - this.at > (live ? LIVE_MS : IDLE_MS)) this.load(cx);
    });
  }

  load(cx) {
    if (this.loading) return;
    this.loading = true; this.at = Date.now();
    const days = this.days;
    cx.spawn(async (cx) => {
      try {
        const r = await exec("python3", ["-I", TOOL(), "summary", "--days", String(days)], { timeout: 30000 });
        if (r.code !== 0) throw new Error((r.stderr || "route_telemetry.py summary failed").trim().split("\n").pop());
        if (days !== this.days) return;
        this.data = JSON.parse(r.stdout);
        this.error = null;
      } catch (e) {
        this.error = String(e?.message ?? e).includes("No such file") ? "Route telemetry needs the agent-chat mod (model/route_telemetry.py)." : String(e?.message ?? e);
      } finally { this.loading = false; cx.notify(); }
    });
  }

  close() { closeOverlay(props().overlay); }

  coach(mode) { return this.data?.coach?.[mode] ?? null; }

  coachBusy(mode) { return Boolean(this.coachRun[mode]) || this.coach(mode)?.state === "running"; }

  /** Asks Claude (route_telemetry.py coach: one `claude -p` on cvp's standard profile); the answer lands in data.coach. */
  askCoach(mode, extra, cx) {
    if (this.coachBusy(mode)) return;
    this.coachRun[mode] = Date.now(); cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await exec("python3", ["-I", TOOL(), "coach", JSON.stringify({ mode, days: this.days, ...extra })], { timeout: 300000 });
        if (r.code !== 0) throw new Error((r.stderr || "coach failed").trim().split("\n").pop());
        const v = JSON.parse(r.stdout);
        if (this.data) this.data.coach = { ...(this.data.coach ?? {}), [mode]: v };
        if (v.state === "failed") this.say(`Claude couldn't answer: ${v.error}`, cx);
      } catch (e) { this.say(`Claude couldn't answer: ${String(e?.message ?? e)}`, cx); }
      finally { this.coachRun[mode] = null; cx.notify(); }
    });
  }

  sendQuestion(cx) {
    const text = this.question.value().trim();
    if (!text || this.coachBusy("ask")) return;
    this.askCoach("ask", { text }, cx);
    this.question.set_value(""); this.question.blur(); this.handle.focus(); this.hidAsk = null;
  }

  /** A proposal from the Overview: made in the Tags editor (unsaved), which opens on its tag. */
  applyHere(p, cx) { this.tags.apply(p, cx); this.tab = "tags"; cx.notify(); }

  say(text, cx) {
    this.flash = text; cx.notify();
    cx.timer.after(2200, (cx) => { if (this.flash === text) { this.flash = null; cx.notify(); } });
  }

  setDays(days, cx) { if (days === this.days) return; this.days = days; this.data = null; this.load(cx); cx.notify(); }

  /** Routes, narrowed by the verdict, tag or miss reason picked. */
  routes() {
    const f = this.filter;
    return (this.data?.routes ?? []).filter((r) => (f.verdict === "all" || r.verdict === f.verdict)
      && (!f.tag || r.tags.includes(f.tag)) && (!f.kind || r.kinds.includes(f.kind)));
  }

  /** Opens Routes narrowed to a tag, a miss reason or one route. */
  drill({ tag = null, kind = null, route = null }, cx) {
    this.tab = "routes";
    this.filter = { verdict: "all", tag, kind };
    const list = this.routes();
    this.routeAt = Math.max(0, route ? list.findIndex((r) => r.id === route) : 0);
    this.sel = list[this.routeAt]?.id ?? null;
    this.receiptOpen = false;
    this.list.scroll_to_item(this.routeAt);
    cx.notify();
  }

  pick(i, cx) {
    const list = this.routes();
    if (!list.length) return;
    this.routeAt = Math.max(0, Math.min(list.length - 1, i));
    this.sel = list[this.routeAt].id;
    this.receiptOpen = false;
    this.list.scroll_to_item(this.routeAt);
    cx.notify();
  }

  current() {
    const list = this.routes();
    return list.find((r) => r.id === this.sel) ?? list[0] ?? null;
  }

  openChat(r, cx) {
    if (!r?.terminal || !terminals().some((x) => x.address === r.terminal)) { this.say("That chat isn't open any more", cx); return; }
    this.close();
    run("agent.focus", { terminal: r.terminal });
  }

  /** Closes, unless tags have unsaved changes: then the first Esc says so and a second one within 3 s closes. */
  tryClose(cx) {
    if (this.tags.diff().length && Date.now() - this.closeAsked > 3000) {
      this.closeAsked = Date.now(); this.say("Unsaved tag changes: esc again to close without them", cx); return;
    }
    this.close();
  }

  key(e, cx) {
    const m = e.modifiers ?? {}, k = m.control || m.platform || m.alt ? e.keystroke : (e.key_char ?? e.key);
    const key = e.key === "escape" ? "escape" : e.key === "enter" ? "enter" : e.key === "tab" ? (m.shift ? "shift-tab" : "tab") : k;
    // A text box has the keyboard: Esc hands it back to the window, everything else types.
    if (this.typing) { if (key !== "escape") return false; this.tags.adding = false; this.handle.focus(); return true; }
    if (this.keysOpen) { if (["escape", "?", "q"].includes(key)) this.keysOpen = false; return true; }
    if (this.tags.reviewing) {
      if (key === "escape") { this.tags.reviewing = false; return true; }
      if (key === "enter") { this.tags.save(cx); return true; }
      return true;
    }
    const tags = this.data?.tags ?? [];
    const order = ["overview", "routes", "tags"];
    switch (key) {
      case "escape": case "q": this.tryClose(cx); return true;
      case "?": this.keysOpen = true; return true;
      case "tab": case "shift-tab": this.tab = order[(order.indexOf(this.tab) + (key === "tab" ? 1 : 2)) % 3]; return true;
      case "1": this.tab = "overview"; return true;
      case "2": this.tab = "routes"; return true;
      case "3": this.tab = "tags"; return true;
      case "[": case "]": {
        const i = RANGES.findIndex((r) => r[1] === this.days), n = (i + (key === "]" ? 1 : -1) + RANGES.length) % RANGES.length;
        this.setDays(RANGES[n][1], cx); return true;
      }
      case "r": this.load(cx); if (!this.tags.diff().length) cx.spawn(async (cx) => this.tags.load(cx)); this.say("Refreshing", cx); return true;
    }
    if (this.tab === "tags") {
      const ed = this.tags;
      if (key === "j" || e.key === "down") { ed.move(1); return true; }
      if (key === "k" || e.key === "up") { ed.move(-1); return true; }
      if (key === "a") { ed.word.focus(); return true; }
      if (key === "t") { ed.prompt.focus(); return true; }
      if (key === "i") { ed.how.focus(); return true; }
      if (key === "n") { ed.startNew(cx); return true; }
      if (key === "o" && ed.tag()) { ed.tag().off = !ed.tag().off; return true; }
      if (key === "s" && ed.diff().length) { ed.reviewing = true; return true; }
      if (key === "c") { ed.ask.focus(); return true; }
      return false;
    }
    if (this.tab === "overview") {
      if (key === "j" || e.key === "down") { this.tagAt = Math.min(tags.length - 1, this.tagAt + 1); return true; }
      if (key === "k" || e.key === "up") { this.tagAt = Math.max(0, this.tagAt - 1); return true; }
      if (key === "enter" && tags[this.tagAt]) { this.drill({ tag: tags[this.tagAt].id }, cx); return true; }
      if (key === "a") { this.question.focus(); return true; }
      return false;
    }
    const list = this.routes();
    if (key === "j" || e.key === "down") { this.pick(this.routeAt + 1, cx); return true; }
    if (key === "k" || e.key === "up") { this.pick(this.routeAt - 1, cx); return true; }
    if (key === "g") { this.pick(0, cx); return true; }
    if (key === "G") { this.pick(list.length - 1, cx); return true; }
    if (key === "f") { const i = FILTERS.findIndex((f) => f[0] === this.filter.verdict); this.filter = { ...this.filter, verdict: FILTERS[(i + 1) % FILTERS.length][0] }; this.pick(0, cx); return true; }
    if (key === "x") { this.filter = { verdict: "all", tag: null, kind: null }; this.pick(0, cx); return true; }
    if (key === "enter" || key === "o") { this.openChat(this.current(), cx); return true; }
    if (key === "y" && this.current()) { cx.write_to_clipboard(this.current().id); this.say(`Copied ${this.current().id}`, cx); return true; }
    if (key === "e") { this.receiptOpen = !this.receiptOpen; return true; }
    return false;
  }

  chips() {
    const common = [{ caps: ["tab"], label: "next view" }, { caps: ["[", "]"], label: "range" }];
    if (this.typing) return [{ caps: ["enter"], label: "send / add" }, { caps: ["shift", "enter"], label: "new line" }, { caps: ["escape"], label: "done typing" }];
    if (this.tab === "tags") return [{ caps: ["j", "k"], label: "tags" }, { caps: ["a"], label: "add word" }, { caps: ["t"], label: "try" },
      { caps: ["i"], label: "edit line" }, { caps: ["c"], label: "ask Claude" }, { caps: ["n"], label: "new tag" }, { caps: ["s"], label: "review & save" }, ...common, { caps: ["escape"], label: "close" }];
    if (this.tab === "overview") return [{ caps: ["j", "k"], label: "tags" }, { caps: ["enter"], label: "its routes" }, { caps: ["a"], label: "ask Claude" }, ...common, { caps: ["escape"], label: "close" }];
    return [{ caps: ["j", "k"], label: "routes" }, { caps: ["enter"], label: "open chat" }, { caps: ["f"], label: "filter" },
      { caps: ["x"], label: "clear" }, { caps: ["e"], label: "receipt" }, ...common, { caps: ["y"], label: "copy id" }, { caps: ["escape"], label: "close" }];
  }

  keyGroups() {
    return [
      { title: "Anywhere", chips: [
        { caps: ["tab"], label: "Overview, Routes, Tags (1, 2, 3 too)" }, { caps: ["[", "]"], label: "7 days, 30 days, all" },
        { caps: ["r"], label: "refresh" }, { caps: ["escape"], label: "close (q too)" }] },
      { title: "Overview", chips: [{ caps: ["j", "k"], label: "move through the tags" }, { caps: ["enter"], label: "the tag's routes" },
        { caps: ["a"], label: "ask Claude about your routes" }] },
      { title: "Tags", chips: [
        { caps: ["j", "k"], label: "move through the tags" }, { caps: ["a"], label: "add a trigger word" },
        { caps: ["t"], label: "try a prompt" }, { caps: ["i"], label: "edit the brief line" }, { caps: ["n"], label: "new tag" },
        { caps: ["o"], label: "turn the tag off / on" }, { caps: ["c"], label: "describe a change for Claude" }, { caps: ["s"], label: "review, then enter to save" },
        { caps: ["escape"], label: "leave a text box" }] },
      { title: "Routes", chips: [
        { caps: ["j", "k"], label: "move (g, G: first, last)" }, { caps: ["enter"], label: "open its chat (o too)" },
        { caps: ["f"], label: "all, hits, partial, misses" }, { caps: ["x"], label: "clear the filter" },
        { caps: ["e"], label: "show the whole receipt" }, { caps: ["y"], label: "copy the route id" }] },
    ];
  }

  // ---- Pieces -------------------------------------------------------------------------------------------------

  card(t) { return v_flex().rounded(11).border_1().border_color(t.border).bg(t.background); }

  verdictIcon(t, v, size = 12) {
    if (v.status === "sent" || v.status === "running") return svg(ICON("spinner")).size(size + 1).flex_none().text_color(t.working).spin(900);
    const d = VERDICT[v.verdict];
    return d ? svg(ICON(d[0])).size(size).flex_none().text_color(STATUS[v.verdict]) : div().size(size).flex_none();
  }

  segmented(t, id, items, on, pick) {
    return h_flex().flex_none().h(28).p(2).gap(2).rounded(9).border_1().border_color(t.border).bg(t.background)
      .children(items.map(([key, label, n]) => h_flex().id(`${id}-${key}`).h_full().px(9).gap(5).items_center().rounded(7).cursor_pointer()
        .text_size(12).font_medium().text_color(on === key ? t.foreground : t.muted)
        .when(on === key, (el) => el.bg(t.raised)).hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => pick(key, cx))
        .child(label)
        .when(n != null, (el) => el.child(div().font_family(MONO).text_size(10.5).text_color(t.dim).child(String(n))))));
  }

  header(t) {
    const tabs = [["overview", "Overview"], ["routes", "Routes"], ["tags", "Tags"]];
    // The dialog is a share of the window (mod.json), so its side columns follow its width; measured here, not on the root.
    return h_flex().id("routing-head").flex_none().h(52).pl(18).pr(12).gap(10).items_center().border_b_1().border_color(t.border)
      .on_size_change((s, cx) => { const w = Math.round(s.width / (settings()?.zoom || 1)); if (w !== this.w) { this.w = w; cx.notify(); } })
      .child(svg(ICON("route")).size(16).text_color(t.accent))
      .child(div().text_size(15).font_semibold().child("Routing"))
      .child(h_flex().ml(10).gap(2).children(tabs.map(([key, label]) => div().id(`tab-${key}`).h(28).px(10).flex().items_center().rounded(7)
        .cursor_pointer().text_size(12.5).font_medium().text_color(this.tab === key ? t.foreground : t.muted)
        .when(this.tab === key, (el) => el.bg(t.raised)).hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => { this.tab = key; cx.notify(); }).child(label))))
      .child(div().flex_1())
      .when(this.loading && Boolean(this.data), (el) => el.child(svg(ICON("spinner")).size(13).text_color(t.dim).spin(900)))
      .child(this.segmented(t, "range", RANGES.map(([l, d]) => [d, l]), this.days, (d, cx) => this.setDays(d, cx)))
      .child(div().id("close").size(30).flex().items_center().justify_center().rounded(8).cursor_pointer().text_color(t.muted)
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Close (esc)").on_click((_e, cx) => this.tryClose(cx))
        .child(svg(ICON("x")).size(14)));
  }

  // ---- Overview -----------------------------------------------------------------------------------------------

  kpis(t) {
    const k = this.data.kpis ?? {};
    const out = (k.leadOut ?? 0) + (k.subOut ?? 0);
    const models = Object.entries(k.byModel ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([m, n]) => `${modelName(m).split(" ")[0]} ${pct(n, out)}`).join(" · ");
    const tiles = [
      ["Hit rate", pct(k.hits, k.judged), "%", k.judged ? `${k.hits} of ${k.judged} routes` : "no routes yet", k.judged ? k.hits / k.judged : 0, STATUS.hit],
      ["Skill loaded", pct(k.skill, k.briefed), "%", k.briefed ? `${k.skill} of ${k.briefed} briefs` : "—", k.briefed ? k.skill / k.briefed : 0, t.accent],
      ["Delegated", pct(k.subOut, out), "%", out ? `of output · ${models}` : "of output tokens", out ? k.subOut / out : 0, FAMILY.haiku],
      ["Routes", String(k.routes ?? 0), "", `${k.subagents ?? 0} subagents${k.running ? ` · ${k.running} running` : ""}`, 1, t.border],
    ];
    return h_flex().flex_none().gap(10).children(tiles.map(([label, value, unit, note, share, color], i) => this.card(t).id(`kpi-${i}`).relative()
      .flex_1().min_w(0).h(88).px(14).pt(12).overflow_hidden()
      .child(div().text_size(11.5).text_color(t.muted).child(label))
      .child(h_flex().h(34).gap(2).items_end()
        .child(div().text_size(26).font_semibold().text_color(t.foreground).child(value))
        .when(Boolean(unit) && value !== "—", (el) => el.child(div().pb(5).text_size(15).font_medium().text_color(t.muted).child(unit))))
      .child(div().w_full().truncate().text_size(11.5).text_color(t.muted).child(note))
      .child(div().absolute().left(0).right(0).bottom(0).h(3).bg(t.hover)
        .child(div().h(3).w(`${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`).bg(color)))));
  }

  chart(t) {
    const days = this.data.daily ?? [];
    const max = Math.max(3, ...days.map((d) => d.hit + d.partial + d.miss));
    const unit = 80 / max;
    const hov = days[this.hoverDay];
    const legend = [["hit", "Hit"], ["partial", "Partial"], ["miss", "Miss"]];
    return this.card(t).flex_none().h(150).px(14).pt(11).pb(8)
      .child(h_flex().h(18).gap(14).items_center()
        .child(div().text_size(12.5).font_semibold().child("Verdicts per day"))
        .child(div().flex_1())
        .when(Boolean(hov), (el) => el.child(div().text_size(11.5).text_color(t.foreground)
          .child(`${dayLabel(hov.date)} · ${hov.hit} hit · ${hov.partial} partial · ${hov.miss} miss`)))
        .when(!hov, (el) => el.children(legend.map(([k, l]) => h_flex().gap(5).items_center().text_size(11.5).text_color(t.muted)
          .child(svg(ICON(VERDICT[k][0])).size(11).text_color(STATUS[k])).child(l)))))
      .child(h_flex().mt(8).h(86).gap(days.length > 10 ? 6 : 14).items_end().border_b_1().border_color(t.border)
        .children(days.map((d, i) => {
          const parts = [["miss", d.miss], ["partial", d.partial], ["hit", d.hit]].filter((p) => p[1] > 0);
          return v_flex().id(`day-${i}`).flex_1().h_full().justify_end()
            .on_hover((h, cx) => { this.hoverDay = h ? i : this.hoverDay === i ? -1 : this.hoverDay; cx.notify(); })
            .opacity(this.hoverDay === -1 || this.hoverDay === i ? 1 : 0.45)
            .children(parts.map(([k, n], j) => div().w_full().h(Math.max(2, n * unit - 2)).bg(STATUS[k])
              .when(j === 0, (el) => el.rounded_t(4)).when(j < parts.length - 1, (el) => el.mb(2))));
        })))
      .child(h_flex().mt(4).justify_between().font_family(MONO).text_size(10.5).text_color(t.muted)
        .child(div().child(days[0] ? dayLabel(days[0].date) : ""))
        .child(div().child(days.length > 2 ? dayLabel(days[Math.floor(days.length / 2)].date) : ""))
        .child(div().child(days.length ? dayLabel(days[days.length - 1].date) : "")));
  }

  tagTable(t) {
    const tags = this.data.tags ?? [];
    const max = Math.max(1, ...tags.map((g) => g.routes));
    this.tagAt = Math.max(0, Math.min(this.tagAt, tags.length - 1));
    const cols = (row) => row;
    const head = h_flex().flex_none().h(28).px(14).gap(10).items_center().border_b_1().border_color(t.border).text_size(11).text_color(t.muted)
      .child(div().w(100).flex_none().child("Tag")).child(div().flex_1().child("Applied")).child(div().w(72).flex_none().child("Dismissed"))
      .child(div().w(118).flex_none().child("Hit rate")).child(div().w(64).flex_none().text_right().child("Delegated"));
    const rows = tags.map((g, i) => {
      const ran = g.hit + g.partial + g.miss, out = g.leadOut + g.subOut, on = i === this.tagAt;
      const noisy = g.suggested >= 4 && g.dismissed * 2 >= g.suggested;
      return cols(h_flex().id(`tag-${g.id}`).flex_none().h(30).px(14).gap(10).items_center().border_b_1().border_color(t.hover)
        .cursor_pointer().when(on, (el) => el.bg(t.selected)).hover((s) => s.bg(t.hover))
        .tooltip(`Routes with #${g.id}`)
        .on_click((_e, cx) => { this.tagAt = i; this.drill({ tag: g.id }, cx); })
        .child(h_flex().w(100).flex_none().gap(6).items_center()
          .child(div().h(20).px(7).flex().items_center().rounded(6).border_1().border_color(t.border).bg(t.raised)
            .font_family(MONO).text_size(11).text_color(t.foreground).child(`#${g.id}`))
          .when(noisy, (el) => el.child(svg(ICON("alert")).size(12).text_color(STATUS.partial))))
        .child(h_flex().flex_1().min_w(0).gap(8).items_center()
          .child(div().flex_1().min_w(0).h(6).rounded(3).bg(t.hover)
            .child(div().h(6).rounded(3).bg(t.muted).w(`${Math.round((100 * g.routes) / max)}%`)))
          .child(div().w(22).flex_none().text_right().font_family(MONO).text_size(11.5).child(String(g.routes))))
        .child(div().w(72).flex_none().font_family(MONO).text_size(11.5).child(g.suggested ? `${g.dismissed} of ${g.suggested}` : "—"))
        .child(h_flex().w(118).flex_none().gap(7).items_center()
          .child(h_flex().w(72).flex_none().h(6).gap(2)
            .when(!ran, (el) => el.child(div().flex_1().h(6).rounded(3).bg(t.hover)))
            .children([["hit", g.hit], ["partial", g.partial], ["miss", g.miss]].filter((p) => p[1] > 0)
              .map(([k, n]) => div().h(6).rounded(3).bg(STATUS[k]).flex_grow(n).flex_basis(0).min_w(3))))
          .child(div().font_family(MONO).text_size(11.5).child(ran ? `${pct(g.hit, ran)}%` : "n/a")))
        .child(div().w(64).flex_none().text_right().font_family(MONO).text_size(11.5).child(out ? `${pct(g.subOut, out)}%` : "—")));
    });
    return this.card(t).flex_1().min_h(0).overflow_hidden()
      .child(head)
      .child(rows.length ? v_flex().id("tags").flex_1().min_h(0).overflow_y_scrollbar().children(rows)
        : div().p(14).text_size(12).text_color(t.muted).child("No tags yet: route a message from the chat."));
  }

  issues(t) {
    const list = this.data.issues ?? [];
    return h_flex().flex_none().h(24).gap(6).items_center().overflow_hidden()
      .child(div().flex_none().text_size(11.5).text_color(t.muted).child(list.length ? "Kept from a hit" : "Nothing kept a route from a hit"))
      .children(list.slice(0, 4).map((x) => h_flex().id(`issue-${x.kind}`).flex_none().h(22).px(8).gap(6).items_center().rounded(6)
        .border_1().border_color(t.border).bg(t.hover).cursor_pointer().text_size(11.5).hover((s) => s.bg(t.selected))
        .tooltip("Show these routes").on_click((_e, cx) => this.drill({ kind: x.kind }, cx))
        .child(x.label).child(div().font_family(MONO).text_size(11).text_color(t.muted).child(String(x.n)))));
  }

  insights(t) {
    const list = this.data.insights ?? [];
    const icon = { warn: ["alert", STATUS.partial], good: ["check", STATUS.hit], info: ["info", t.muted] };
    return this.card(t).w(this.side(286, 0.25, 340)).flex_none().overflow_hidden()
      .child(h_flex().flex_none().h(40).px(12).gap(8).items_center().border_b_1().border_color(t.border)
        .child(div().text_size(12.5).font_semibold().child("Insights"))
        .child(div().flex_1())
        .child(div().text_size(11).text_color(t.muted).child(`from ${this.data.kpis?.routes ?? 0} routes`)))
      .child(v_flex().id("insights-list").flex_1().min_h(0).p(10).gap(8).overflow_y_scrollbar()
        .children(this.claudeCards(t))
        .when(!list.length, (el) => el.child(div().text_size(12).text_color(t.muted).child("Nothing stands out yet.")))
        .children(list.map((x, i) => {
          const [name, color] = icon[x.kind] ?? icon.info;
          const target = x.route ? { route: x.route } : x.tag ? { tag: x.tag } : null;
          return v_flex().id(`insight-${i}`).flex_none().p(10).gap(3).rounded(9).border_1().border_color(t.border).bg(t.popover)
            .child(h_flex().gap(9).items_start()
              .child(div().size(22).flex_none().flex().items_center().justify_center().rounded(6).bg(t.hover)
                .child(svg(ICON(name)).size(13).text_color(color)))
              .child(v_flex().flex_1().min_w(0).gap(3)
                .child(div().whitespace_normal().text_size(12.5).font_semibold().child(x.title))
                .child(div().whitespace_normal().text_size(12).text_color(t.muted).child(x.body))))
            .when(Boolean(target), (el) => el.child(h_flex().pl(31).pt(5).gap(6)
              .child(h_flex().id(`insight-${i}-go`).h(24).px(8).gap(5).items_center().rounded(7).border_1().border_color(t.input)
                .cursor_pointer().text_size(11.5).font_medium().hover((s) => s.bg(t.hover))
                .on_click((_e, cx) => this.drill(target, cx))
                .child(x.route ? "Show the route" : `Routes`)
                .child(svg(ICON("arrow-right")).size(11).text_color(t.muted)))
              .when(Boolean(x.tag), (el) => el.child(h_flex().id(`insight-${i}-tune`).h(24).px(8).gap(5).items_center().rounded(7)
                .border_1().border_color(t.input).cursor_pointer().text_size(11.5).font_medium().hover((s) => s.bg(t.hover))
                .on_click((_e, cx) => { this.tab = "tags"; this.tags.select(x.tag); cx.notify(); })
                .child(`Tune #${x.tag}`)))));
        })))
      .child(h_flex().flex_none().p(10).gap(6).items_end().border_t_1().border_color(t.border)
        .child(Textarea.new(this.question).flex_1().min_w(0).px(9).py(6).rounded(8).border_1().border_color(t.input).bg(t.popover).text_size(12).text_color(t.foreground))
        .child(this.coachBusy("ask")
          ? div().size(30).flex_none().flex().items_center().justify_center().child(svg(ICON("spinner")).size(14).text_color(t.accent).spin(900))
          : div().id("ask-send").size(30).flex_none().flex().items_center().justify_center().rounded(8).cursor_pointer()
            .bg(this.question.value().trim() ? t.accent : t.raised).hover((s) => s.opacity(0.88))
            .tooltip("Ask Claude about your routes").on_click((_e, cx) => this.sendQuestion(cx))
            .child(svg(ICON("arrow-right")).size(13).text_color(this.question.value().trim() ? t.accent_foreground : t.muted))));
  }

  /** Claude's part of the Insights card: its answer to the last question, and its last review of the tags. */
  claudeCards(t) {
    const ask = this.coach("ask"), tune = this.coach("tune"), out = [];
    const box = (id) => v_flex().id(id).flex_none().p(10).gap(5).rounded(9).border_1().border_color(`${t.accent}55`).bg(t.popover);
    const label = (text) => h_flex().gap(6).items_center().text_size(10.5).text_color(t.muted)
      .child(svg(ICON("info")).size(11).text_color(t.accent)).child(div().flex_1().min_w(0).truncate().child(text));
    const ghost = (id, text, go) => h_flex().id(id).flex_none().h(24).px(8).gap(5).items_center().rounded(7).border_1().border_color(t.input)
      .cursor_pointer().text_size(11.5).font_medium().hover((s) => s.bg(t.hover)).on_click((_e, cx) => go(cx))
      .child(text).child(svg(ICON("arrow-right")).size(11).text_color(t.muted));
    if (this.coachBusy("ask")) {
      out.push(box("claude-ask").child(h_flex().gap(8).items_center().text_size(11.5).text_color(t.muted)
        .child(svg(ICON("spinner")).size(13).flex_none().text_color(t.accent).spin(900)).child("Claude is reading your routes…")));
    } else if (ask && ask.id !== this.hidAsk && ask.state !== "running") {
      out.push(box("claude-ask")
        .child(h_flex().gap(6).items_start()
          .child(div().flex_1().min_w(0).whitespace_normal().text_size(11).text_color(t.muted).child(`You asked: “${ask.text}”`))
          .child(div().id("claude-ask-x").size(18).flex_none().flex().items_center().justify_center().rounded(5).cursor_pointer().hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => { this.hidAsk = ask.id; cx.notify(); }).child(svg(ICON("x")).size(10).text_color(t.muted))))
        .child(div().whitespace_normal().text_size(12).text_color(ask.state === "failed" ? "#f0a5ad" : t.foreground)
          .child(ask.state === "failed" ? `Claude couldn't answer: ${ask.error}` : plain(ask.answer || ask.headline)))
        .children((ask.proposals ?? []).map((p, i) => h_flex().flex_wrap().pt(2).gap(6).items_center()
          .child(div().flex_1().min_w(0).whitespace_normal().text_size(11.5).font_semibold().child(p.title))
          .child(ghost(`claude-ask-p${i}`, this.tags.applied(p) ? "Applied" : `Apply in #${p.tag}`, (cx) => this.applyHere(p, cx)))))
        .child(label(`${ask.model ?? "Claude"} · ${ask.profile ?? "claude"} · ${ask.seconds} s`)));
    }
    if (this.coachBusy("tune")) {
      out.push(box("claude-tune").child(h_flex().gap(8).items_center().text_size(11.5).text_color(t.muted)
        .child(svg(ICON("spinner")).size(13).flex_none().text_color(t.accent).spin(900)).child("Claude is reviewing the tags…")));
    } else if (tune?.state === "done") {
      const n = tune.proposals.length, first = tune.proposals[0];
      out.push(box("claude-tune")
        .child(div().whitespace_normal().text_size(12.5).font_semibold().child(tune.headline || (n ? "Claude drafted changes" : "Nothing worth changing yet")))
        .child(h_flex().pt(2).gap(6)
          .when(n > 0, (el) => el.child(ghost("claude-tune-go", `${n} change${n === 1 ? "" : "s"} in Tags`, (cx) => { this.tab = "tags"; if (first && this.tags.cur?.tags[first.tag]) this.tags.select(first.tag); cx.notify(); })))
          .when(tune.stale, (el) => el.child(ghost("claude-tune-again", "Ask again", (cx) => this.askCoach("tune", {}, cx)))))
        .child(label(`Claude's review · ${tune.model ?? "Claude"} · ${tune.profile ?? "claude"}${tune.stale ? " · new data since" : ""}`)));
    } else {
      out.push(box("claude-tune")
        .child(div().whitespace_normal().text_size(11.5).text_color(t.muted).child("Claude can review your tags against these routes and the suggestion log."))
        .when(tune?.state === "failed", (el) => el.child(div().whitespace_normal().text_size(11.5).text_color("#f0a5ad").child(`Last try: ${tune.error}`)))
        .child(h_flex().pt(2).child(ghost("claude-tune-start", "Review the tags", (cx) => this.askCoach("tune", {}, cx)))));
    }
    return out;
  }

  overview(t) {
    return v_flex().flex_1().min_h(0).p(16).gap(14)
      .child(this.kpis(t))
      .child(h_flex().flex_1().min_h(0).gap(14).items_stretch()
        .child(v_flex().flex_1().min_w(0).min_h(0).gap(12).child(this.chart(t)).child(this.tagTable(t)).child(this.issues(t)))
        .child(this.insights(t)));
  }

  // ---- Routes -------------------------------------------------------------------------------------------------

  dots(t, r) {
    const color = { ok: t.accent, warn: STATUS.partial, fail: STATUS.miss, run: t.working };
    return h_flex().flex_none().gap(4).items_center().children(r.dots.map((d) => d === "skip"
      ? div().size(6).rounded(3).border_1().border_color(t.dim) : div().size(6).rounded(3).bg(color[d] ?? t.dim)));
  }

  routeRow(t, r, i) {
    const on = i === this.routeAt;
    return v_flex().id(`route-${r.id}`).flex_none().px(10).py(8).gap(5).rounded(9).cursor_pointer()
      .when(on, (el) => el.bg(t.raised).border_1().border_color(t.border)).when(!on, (el) => el.border_1().border_color("#00000000"))
      .hover((s) => s.bg(t.hover)).on_click((_e, cx) => this.pick(i, cx))
      .child(h_flex().gap(8).items_center().child(this.verdictIcon(t, r))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).child(r.task || r.id)))
      .child(h_flex().pl(20).gap(8).items_center().font_family(MONO).text_size(10.5).text_color(t.muted)
        .child(div().flex_none().child(stamp(r.sentAt))).child(div().flex_none().child("·"))
        .child(div().flex_1().min_w(0).truncate().child(r.subs)).child(this.dots(t, r)));
  }

  routeList(t) {
    const all = this.data.routes ?? [], list = this.routes(), f = this.filter;
    const counts = { all: all.length, hit: 0, partial: 0, miss: 0 };
    for (const r of all) if (counts[r.verdict] != null) counts[r.verdict]++;
    const label = f.tag ? `#${f.tag}` : f.kind ? (this.data.issues.find((x) => x.kind === f.kind)?.label ?? f.kind) : null;
    return v_flex().w(this.side(300, 0.3, 400)).flex_none().min_h(0).border_r_1().border_color(t.border)
      .child(h_flex().flex_none().px(8).pt(8).pb(4)
        .child(h_flex().w_full().h(28).p(2).gap(2).rounded(9).border_1().border_color(t.border).bg(t.background)
          .children(FILTERS.map(([key, l]) => h_flex().id(`filter-${key}`).flex_1().h_full().gap(5).items_center().justify_center().rounded(7)
            .cursor_pointer().text_size(11.5).font_medium().text_color(f.verdict === key ? t.foreground : t.muted)
            .when(f.verdict === key, (el) => el.bg(t.raised)).hover((s) => s.text_color(t.foreground))
            .on_click((_e, cx) => { this.filter = { ...this.filter, verdict: key }; this.pick(0, cx); })
            .child(l).child(div().font_family(MONO).text_size(10.5).text_color(t.dim).child(String(counts[key])))))))
      .when(Boolean(label), (el) => el.child(h_flex().flex_none().px(10).pb(4).gap(6).items_center().text_size(11.5).text_color(t.muted)
        .child("Only").child(div().h(20).px(7).flex().items_center().rounded(6).bg(t.raised).text_color(t.foreground).child(label))
        .child(div().id("filter-clear").size(18).flex().items_center().justify_center().rounded(5).cursor_pointer()
          .hover((s) => s.bg(t.hover)).tooltip("Clear (x)").on_click((_e, cx) => { this.filter = { verdict: "all", tag: null, kind: null }; this.pick(0, cx); })
          .child(svg(ICON("x")).size(10).text_color(t.muted)))))
      .child(list.length
        ? v_flex().id("routes").flex_1().min_h(0).px(8).pb(8).gap(2).overflow_y_scrollbar().track_scroll(this.list)
          .children(list.map((r, i) => this.routeRow(t, r, i)))
        : div().p(14).text_size(12).text_color(t.muted).child(all.length ? "No routes match." : "No routes yet: send one from the chat."));
  }

  timeline(t, r) {
    const color = { ok: t.accent, warn: STATUS.partial, fail: STATUS.miss, run: t.working };
    return this.card(t).flex_none().px(14).pt(11).pb(12)
      .child(h_flex().gap(10).items_center()
        .child(div().text_size(12).font_semibold().child("Timeline"))
        .child(div().font_family(MONO).text_size(11).text_color(t.muted).child(r.duration != null ? dur(r.duration) : r.status === "running" ? "running" : "")))
      .child(div().relative().mt(12)
        .child(div().absolute().top(6).left("10%").right("10%").h(2).rounded(1).bg(t.border))
        .child(h_flex().children(STEPS.map((name, i) => {
          const at = r.steps[i], d = r.dots[i];
          const filled = d !== "skip";
          return v_flex().flex_1().min_w(0).items_center().gap(2)
            .child(filled ? div().size(14).rounded(7).border_2().border_color(t.background).bg(color[d] ?? t.dim)
              : div().size(14).rounded(7).border_2().border_color(t.dim).bg(t.background))
            .child(div().mt(4).text_size(11).text_color(t.foreground).child(name))
            .child(div().font_family(MONO).text_size(10.5).text_color(t.muted)
              .child(i === 0 ? stamp(r.sentAt).split(" ").pop() : at != null ? `+${dur(at)}` : d === "fail" ? "failed" : d === "run" ? "…" : "skipped"));
        }))));
  }

  subagents(t, r) {
    const head = h_flex().h(28).px(12).gap(10).items_center().border_b_1().border_color(t.border).text_size(11).text_color(t.muted)
      .child(div().w(56).flex_none().child("Role")).child(div().flex_1().child("Subagent")).child(div().w(96).flex_none().child("Model"))
      .child(div().w(44).flex_none().text_right().child("Out")).child(div().w(14).flex_none());
    return this.card(t).flex_none().overflow_hidden().child(head)
      .when(!r.dispatches.length, (el) => el.child(div().h(32).px(12).flex().items_center().text_size(12).text_color(t.muted)
        .child(r.status === "running" || r.status === "sent" ? "No subagents yet." : "Nothing was dispatched.")))
      .children(r.dispatches.map((d, i) => h_flex().id(`sub-${i}`).h(32).px(12).gap(10).items_center().border_b_1().border_color(t.hover).text_size(12)
        .tooltip(d.launch === "denied" ? `Refused: ${d.deny ?? ""}` : d.error ? `API error ${d.error}` : d.stopped ? `${d.type} · ${d.via} · stopped before it reported` : `${d.type} · ${d.via}`)
        .child(div().w(56).flex_none().font_family(MONO).text_size(10.5).text_color(t.accent).child(d.role))
        .child(div().flex_1().min_w(0).truncate().child(d.desc))
        .child(h_flex().w(96).flex_none().gap(6).items_center().font_family(MONO).text_size(11)
          .child(div().size(8).rounded(2).flex_none().bg(d.launch === "launched" ? modelColor(d.modelId) : t.dim))
          .child(d.model || "—"))
        .child(div().w(44).flex_none().text_right().font_family(MONO).text_size(11).text_color(d.error ? STATUS.miss : t.foreground)
          .child(d.error ? (/^\d{3}/.exec(d.error)?.[0] ?? "error") : d.out || "—"))
        // Stopped before it reported (by you, or the lead's TaskStop): a stop mark, not a fail.
        .child(svg(ICON(d.stopped ? "stop-filled" : d.ok ? "check" : "x")).size(12).flex_none()
          .text_color(d.stopped ? STATUS.partial : d.ok ? STATUS.hit : STATUS.miss))));
  }

  split(t, r) {
    const parts = [["Lead", r.leadId ?? "", r.leadOut],
      ...Object.entries(r.split).map(([m, n]) => [modelName(m).split(" ")[0], m, n])].filter((p) => p[2] > 0);
    const total = parts.reduce((a, p) => a + p[2], 0);
    if (!total) return null;
    const models = [...new Set(parts.map((p) => p[1]).filter(Boolean))];
    return v_flex().flex_none().gap(7)
      .child(h_flex().gap(12).items_center().text_size(11.5).text_color(t.muted)
        .child(div().text_size(12).font_semibold().text_color(t.foreground).child("Output tokens"))
        .child(`${pct(total - r.leadOut, total)}% by subagents`)
        .child(div().flex_1())
        .children(models.map((m) => h_flex().gap(5).items_center().child(div().size(8).rounded(2).bg(modelColor(m))).child(modelName(m) || m))))
      .child(h_flex().h(22).gap(2).children(parts.map(([label, m, n], i) => div().h_full().flex_grow(n).flex_basis(0).min_w(24).px(8)
        .flex().items_center().overflow_hidden().bg(modelColor(m))
        .when(i === 0, (el) => el.rounded_l(5)).when(i === parts.length - 1, (el) => el.rounded_r(5))
        .child(div().truncate().font_family(MONO).text_size(10.5).text_color("#101114").child(`${label} ${tok(n)}`)))));
  }

  detail(t) {
    const r = this.current();
    if (!r) return div().flex_1();
    const vcolor = STATUS[r.verdict] ?? t.working;
    const live = r.terminal && terminals().some((x) => x.address === r.terminal);
    const receipt = plain(r.receipt).trim();
    return v_flex().id("detail").flex_1().min_w(0).min_h(0).px(18).py(16).gap(12).overflow_y_scrollbar()
      .child(v_flex().flex_none().gap(6)
        .child(h_flex().gap(10).items_start()
          .child(div().flex_none().h(22).px(8).flex().items_center().rounded(6).border_1().border_color(`${vcolor}66`).bg(`${vcolor}26`)
            .text_size(11.5).font_semibold().child(VERDICT[r.verdict]?.[1] ?? (r.status === "running" ? "Running" : r.status)))
          .child(div().flex_1().min_w(0).whitespace_normal().text_size(14).font_semibold().child(r.task || r.id)))
        .child(div().font_family(MONO).text_size(11).text_color(t.muted).truncate()
          .child([r.id, r.lead && `lead ${r.lead}`, r.routing === "on" ? "Agent Router on" : r.routing === "off" ? "Agent Router off" : "routing unknown",
            r.tags.map((x) => `#${x}`).join(" ")].filter(Boolean).join(" · "))))
      .child(this.timeline(t, r))
      .child(this.subagents(t, r))
      .child(this.split(t, r) ?? div())
      .when(r.issues.length > 0, (el) => el.child(v_flex().flex_none().gap(5)
        .child(div().text_size(12).font_semibold().child("Kept it from a hit"))
        .children(r.issues.map((x) => h_flex().gap(7).items_start().text_size(12).text_color(t.muted)
          .child(svg(ICON("alert")).size(12).mt(2).flex_none().text_color(STATUS.partial))
          .child(div().flex_1().min_w(0).whitespace_normal().child(x))))))
      .when(Boolean(receipt), (el) => el.child(v_flex().id("receipt").flex_none().gap(5).cursor_pointer()
        .on_click((_e, cx) => { this.receiptOpen = !this.receiptOpen; cx.notify(); })
        .child(h_flex().gap(8).items_center().child(div().text_size(12).font_semibold().child("Receipt"))
          .child(div().text_size(11).text_color(t.dim).child(this.receiptOpen ? "click to fold (e)" : "click for all of it (e)")))
        .child(div().whitespace_normal().text_size(12).text_color(t.muted).when(!this.receiptOpen, (el) => el.max_h(54).overflow_hidden())
          .child(receipt))))
      .child(h_flex().flex_none().gap(8).pt(2)
        .child(h_flex().id("open-chat").h(28).px(11).gap(6).items_center().rounded(8).cursor_pointer().text_size(12).font_medium()
          .when(live, (el) => el.bg(t.accent).text_color(t.accent_foreground).hover((s) => s.opacity(0.88)))
          .when(!live, (el) => el.border_1().border_color(t.border).text_color(t.dim))
          .tooltip(live ? "Show the chat that ran it (enter)" : "That chat isn't open any more")
          .on_click((_e, cx) => this.openChat(r, cx))
          .child(svg(ICON("terminal")).size(13)).child("Open chat"))
        .child(h_flex().id("copy-id").h(28).px(11).gap(6).items_center().rounded(8).cursor_pointer().border_1().border_color(t.input)
          .text_size(12).font_medium().hover((s) => s.bg(t.hover))
          .on_click((_e, cx) => { cx.write_to_clipboard(r.id); this.say(`Copied ${r.id}`, cx); })
          .child(svg(ICON("copy")).size(13).text_color(t.muted)).child("Copy id")));
  }

  /** A side column: `base` px at the old 880 px dialog, growing to `share` of a wider one, at most `max`. */
  side(base, share, max) { return Math.max(base, Math.min(max, Math.round(this.w * share))); }

  routesView(t) {
    if (this.sel == null && this.routes().length) this.sel = this.routes()[0].id;
    return h_flex().flex_1().min_h(0).items_stretch().child(this.routeList(t)).child(this.detail(t));
  }

  render() {
    const t = theme();
    const body = this.error && !this.data
      ? v_flex().flex_1().items_center().justify_center().gap(6).p(24).text_size(12.5).text_color(t.muted).child(this.error)
      : !this.data
        ? v_flex().flex_1().items_center().justify_center().text_size(12.5).text_color(t.muted).child("Reading route telemetry…")
        : this.tab === "overview" ? this.overview(t) : this.tab === "routes" ? this.routesView(t) : this.tags.render(t, this.data);
    return v_flex().id("routing").relative().track_focus(this.handle).size_full().bg(t.popover).text_color(t.foreground)
      .on_key_down((e, cx) => { if (this.key(e, cx)) { cx.stop_propagation(); cx.notify(); } })
      .child(this.header(t))
      .child(body)
      .child(keybar(t, { id: "routing", chips: this.chips(), flash: this.flash ?? (this.error && this.data ? `Couldn't refresh: ${this.error}` : null), width: this.w - 20,
        onKeys: (cx) => { this.keysOpen = true; this.handle.focus(); cx.notify(); } }))
      .when(this.keysOpen, (el) => el.child(keysCard(t, { id: "routing", title: "Routing: keys", groups: this.keyGroups(),
        onClose: (cx) => { this.keysOpen = false; cx.notify(); } })));
  }
}
