// The Outputs tab: files agents made for you (HTML pages, PDFs…), kept per branch in the vault next to the feature
// note (<folder>/<repo>/outputs/<branch>/) and listed by the `outputs` command (this folder) in <folder>/.outputs.jsonl.
// This reads them through `outputs json`, filters them (this branch, this repo, everything), searches their titles,
// names and branches (or, with Tab, the text inside them) and opens them.
import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { appHome, exec } from "herdr";
import * as V from "./vault.js";

const ICON = "mods/notes";
const SCRIPT = () => `${appHome()}/mods/notes/outputs`;
const VIEWS = ["branch", "repo", "all"];
const TH_W = 52, TH_H = 40;

// ---- Thumbnails: Quick Look draws a page, a PDF's first page or an image; sips says its size ---------------------

const THUMBS = "cache/notes/thumbs";
const thumbs = new Map();   // `${path}@${mtime}` -> { state: "queued" | "ready" | "none", rel, w, h }
const queue = [];
const MAKE = String.raw`
src=$1 dir=$2 base=$3
[ -e "$src" ] || exit 3
command -v qlmanage >/dev/null 2>&1 || exit 4
mkdir -p "$dir" || exit 1
tmp=$(mktemp -d) || exit 1
qlmanage -t -s 240 -o "$tmp" "$src" >/dev/null 2>&1 || true
f=$(ls "$tmp"/*.png 2>/dev/null | head -n 1)
[ -n "$f" ] || { rm -rf "$tmp"; exit 5; }
mv "$f" "$dir/$base.png"; rm -rf "$tmp"
sips -g pixelWidth -g pixelHeight "$dir/$base.png" 2>/dev/null | awk -v b="$base.png" '/pixelWidth/{w=$2} /pixelHeight/{h=$2} END{print b, w, h}'
`;
function hash(str) {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822507) ^ (b >>> 13); }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}
function thumbFor(e) {
  const key = `${e.path}@${e.mtime ?? e.at}`;
  let th = thumbs.get(key);
  if (!th) { th = { state: "queued" }; thumbs.set(key, th); queue.push([key, e.path]); }
  return th;
}
let pruned = false;
async function makeThumbs() {
  const dir = `${appHome()}/${THUMBS}`;
  if (!pruned) { pruned = true; exec("sh", ["-c", 'find "$1" -type f -mtime +30 -delete 2>/dev/null; true', "sh", dir]).catch(() => null); }
  const batch = queue.splice(0, 4);
  await Promise.all(batch.map(async ([key, path]) => {
    const th = thumbs.get(key);
    const base = hash(key), have = `${dir}/${base}.png`;
    // Made before (an earlier session): only its size is needed.
    const r = await exec("sh", ["-c", `[ -f "$1" ] && sips -g pixelWidth -g pixelHeight "$1" 2>/dev/null | awk -v b="$2.png" '/pixelWidth/{w=$2} /pixelHeight/{h=$2} END{print b, w, h}' || exit 9`, "sh", have, base], { timeout: 10000 })
      .then(r => r.code === 0 && r.stdout.trim() ? r : exec("sh", ["-c", MAKE, "sh", path, dir, base], { timeout: 20000 }))
      .catch(() => null);
    const [name, w, h] = r?.code === 0 ? r.stdout.trim().split(/\s+/) : [];
    if (name && +w && +h) Object.assign(th, { state: "ready", rel: `${THUMBS}/${name}`, w: +w, h: +h });
    else th.state = "none";
  }));
  return batch.length > 0;
}

export const OUTPUT_KEYS = [
  { caps: ["enter"], label: "open" }, { caps: ["r"], label: "show in Finder" }, { caps: ["y"], label: "copy path" },
  { caps: ["o"], label: "its feature note" }, { caps: ["s"], label: "send to agent" }, { caps: ["m"], label: "move into the vault" },
  { caps: ["D"], label: "take off the list" }, { caps: ["v"], label: "branch / repo / all" }, { caps: ["/"], label: "search" },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
function ago(ms) {
  const s = (Date.now() - ms) / 1000, days = Math.round((day(Date.now()) - day(ms)) / 86400000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (days === 0) return `${Math.floor(s / 3600)}h ago`;
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  const d = new Date(ms);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}
function dayLabel(ms) {
  const days = Math.round((day(Date.now()) - day(ms)) / 86400000), d = new Date(ms);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === new Date().getFullYear() ? "" : `, ${d.getFullYear()}`}`;
}

export class OutputsTab {
  constructor(v) {
    this.v = v; this.data = null; this.base = null; this.sel = 0; this.search = null; this.loading = false;
    this.view = (() => { try { return localStorage.getItem("outputs.view"); } catch { return null; } })() ?? "branch";
  }

  async load() {
    if (this.loading) return;
    this.loading = true;
    try {
      const r = await exec("python3", [SCRIPT(), "json"], { timeout: 20000 }).catch(e => ({ code: 1, stderr: String(e) }));
      if (r.code) { this.error = (r.stderr || "outputs json failed").trim().split("\n").pop(); return; }
      const d = JSON.parse(r.stdout);
      this.base = d.base; this.data = d.entries ?? []; this.error = null;
      for (const e of this.data.slice(0, 120)) if (e.exists) thumbFor(e);
    } catch (e) { this.error = String(e.message ?? e); }
    finally { this.loading = false; }
  }

  // Makes queued thumbnails a few at a time, redrawing as they land.
  thumbLoop(cx) {
    if (this.thumbing || !queue.length) return;
    this.thumbing = true;
    cx.spawn(async cx => {
      try { while (queue.length) { if (await makeThumbs()) cx.notify(); } }
      finally { this.thumbing = false; }
    });
  }

  tile(t, e) {
    const box = div().w(TH_W).h(TH_H).flex_none().relative().rounded(6).overflow_hidden().border_1()
      .border_color(e.inVault ? t.border : t.ansi3).bg(t.raised);
    const th = e.exists ? thumbFor(e) : null;
    if (th?.state === "ready") {
      // Fill the tile: pages from their top, images centred.
      const k = Math.max(TH_W / th.w, TH_H / th.h), w = th.w * k, h = th.h * k, img = /\.(png|jpe?g|gif|webp|svg)$/i.test(e.path);
      return box.child(image(th.rel).absolute().left((TH_W - w) / 2).top(img ? (TH_H - h) / 2 : 0).w(w).h(h));
    }
    return box.flex().items_center().justify_center()
      .child(svg(`${ICON}/${e.inVault ? "file-text" : "external"}.svg`).size(15).text_color(!e.exists ? t.dim : t.muted));
  }

  run(args) { return exec("sh", ["-c", 'OUTPUTS_WHO=You; export OUTPUTS_WHO; exec python3 "$@"', "sh", SCRIPT(), ...args], { timeout: 30000 }); }

  // ---- What shows --------------------------------------------------------------------

  here() { const c = this.v.ctx; return c ? { repo: V.slug(c.repo), branch: c.branch ? V.slug(c.branch) : null } : null; }

  inView(e) {
    const h = this.here();
    if (this.view === "all" || this.search) return true;
    if (!h) return false;
    if (this.view === "repo") return e.repo === h.repo;
    return e.repo === h.repo && e.branch === h.branch;
  }

  matches(e) {
    const s = this.search, q = s?.state.value().trim().toLowerCase();
    if (!q) return true;
    if (s.mode === "text") return s.hits?.has(e.path) ?? false;
    const hay = `${e.title} ${e.path.split("/").pop()} ${e.repo ?? ""} ${e.branchName ?? e.branch ?? ""}`.toLowerCase();
    return q.split(/\s+/).every(w => hay.includes(w));
  }

  items() { return (this.data ?? []).filter(e => this.inView(e) && this.matches(e)); }

  // Rows with headers: by day for one branch, else by repo › branch (the newest first).
  groups(items) {
    const out = [], key = e => this.view === "branch" && !this.search ? dayLabel(e.at * 1000)
      : e.repo ? `${e.repo} › ${e.branchName ?? e.branch}` : "Not in a repo";
    const order = [], by = new Map();
    for (const e of items) { const k = key(e); if (!by.has(k)) { by.set(k, []); order.push(k); } by.get(k).push(e); }
    for (const k of order) out.push({ header: k, items: by.get(k) });
    return out;
  }

  // Where a file sits, said short: its path under the branch's folder, else the folder it's in.
  where(e) {
    const m = this.base && e.path.startsWith(this.base + "/") ? e.path.slice(this.base.length + 1).split("/") : null;
    if (m && m[1] === "outputs") return m.slice(3).join("/");
    return V.tilde(e.path);
  }

  // ---- Acting ------------------------------------------------------------------------

  selected() { return this.items()[this.sel] ?? null; }

  open(e) { if (e?.exists) V.openUrl(e.path); else if (e) this.v.flash("That file isn't there any more"); }
  reveal(e) { if (e?.exists) exec(V.macos() ? "open" : "xdg-open", V.macos() ? ["-R", e.path] : [e.path.replace(/\/[^/]*$/, "")]).catch(() => null); }

  noteOf(e) {
    if (!e?.repo || !e.branch) return null;
    const rel = `${this.v.cfg.folder}/${e.repo}/${e.branch}.md`;
    return this.v.notes.includes(rel) ? rel : null;
  }

  openNote(e, cx) {
    const rel = this.noteOf(e);
    if (!rel) return this.v.flash("No feature note for that branch");
    this.v.scope = "vault"; this.search = null;
    this.v.open(rel, cx);
  }

  act(args, done, cx) {
    cx.spawn(async cx => {
      const r = await this.run(args).catch(e => ({ code: 1, stderr: String(e) }));
      this.v.flash(r.code ? (r.stderr || r.stdout || "failed").trim().split("\n").pop() : done);
      await this.load();
      cx.notify();
    });
  }

  remove(e, cx) {
    if (!e) return;
    this.v.confirm(`Take "${e.title}" off the list? The file stays; its line in the feature note goes.`, "Take off the list",
      cx => this.act(["rm", e.path], "Taken off the list", cx), cx);
  }

  // A file made outside the vault (/tmp…) moves into its branch's outputs folder; a folder of them with it, if asked.
  moveIn(e, cx) {
    if (!e) return;
    if (e.inVault) return this.v.flash("Already in the vault");
    const folder = e.path.replace(/\/[^/]*$/, "");
    const branch = e.repo && e.branch ? ["--repo", e.repo, "--branch", e.branchName ?? e.branch] : [];
    const dest = e.repo ? `${e.repo}/outputs/${e.branch}/` : "_outputs/";
    const tmp = /^\/(private\/)?tmp\/[^/]+/.test(folder) && folder.split("/").length > 3;
    this.v.menu = { title: `Move into ${dest}`, sel: 0, items: [
      { key: "f", label: `This file: ${e.path.split("/").pop()}`, run: cx => this.act(["mv", e.path, ...branch], "Moved into the vault", cx) },
      ...(tmp ? [{ key: "d", label: `Its folder: ${V.tilde(folder)}`, run: cx => this.act(["mv", folder, ...branch], "Moved the folder into the vault", cx) }] : []),
      { key: "n", label: "Cancel", run: () => {} },
    ] };
    cx.notify();
  }

  send(e, cx) {
    if (!e) return;
    const where = e.repo ? ` (${e.repo}, branch ${e.branchName ?? e.branch})` : "";
    this.v.sendText(`The output "${e.title}"${where} is at ${e.path}. `, cx);
  }

  setView(view, cx) {
    this.view = view; this.sel = 0;
    try { localStorage.setItem("outputs.view", view); } catch {}
    cx.notify();
  }

  // ---- Search ------------------------------------------------------------------------

  startSearch(mode, cx, value = "") {
    const state = InputState.new({ value, placeholder: mode === "text" ? "Search inside the files…" : "Search titles, files, branches…" });
    this.search = { mode, state, hits: null };
    this.sel = 0;
    state.on("change", (_e, cx) => this.research(cx));
    state.on("submit", (_e, _cx) => this.open(this.selected()));
    state.focus();
    if (value) this.research(cx);
    cx.notify();
  }

  research(cx) {
    const s = this.search;
    if (!s) return;
    this.sel = 0;
    if (s.mode !== "text") return cx.notify();
    const q = s.state.value().trim(), token = s.token = (s.token ?? 0) + 1;
    if (!q) { s.hits = null; return cx.notify(); }
    cx.spawn(async cx => {
      await cx.sleep?.(200);
      if (this.search !== s || s.token !== token) return;
      const paths = (this.data ?? []).filter(e => e.exists).map(e => e.path);
      const r = paths.length ? await exec("rg", ["-l", "-i", "-F", "--", q, ...paths], { timeout: 15000 }).catch(() => null) : null;
      if (this.search !== s || s.token !== token) return;
      s.hits = new Set((r?.stdout ?? "").split("\n").filter(Boolean));
      cx.notify();
    });
  }

  // ---- Keys --------------------------------------------------------------------------

  press(k, cx) {
    const items = this.items(), e = items[this.sel];
    const move = i => { this.sel = Math.max(0, Math.min(items.length - 1, i)); this.v.scroll.scroll_to_item(this.childOf(this.sel)); };
    if (this.search) {
      if (k === "escape") { this.search = null; this.v.handle.focus(); }
      else if (k === "down" || k === "ctrl-j" || k === "ctrl-n") move(this.sel + 1);
      else if (k === "up" || k === "ctrl-k" || k === "ctrl-p") move(this.sel - 1);
      else if (k === "tab") { this.startSearch(this.search.mode === "text" ? "name" : "text", cx, this.search.state.value()); }
      else return false;
      cx.notify(); return true;
    }
    switch (k) {
      case "f": case "/": this.startSearch("name", cx); return true;
      case "j": case "down": move(this.sel + 1); return true;
      case "k": case "up": move(this.sel - 1); return true;
      case "<": move(0); return true;
      case ">": move(items.length - 1); return true;
      case "enter": case "l": case "right": this.open(e); return true;
      case "r": this.reveal(e); return true;
      case "y": if (e) { cx.write_to_clipboard(e.path); this.v.flash("Copied the path"); } return true;
      case "o": this.openNote(e, cx); return true;
      case "s": this.send(e, cx); return true;
      case "m": this.moveIn(e, cx); return true;
      case "D": this.remove(e, cx); return true;
      case "v": this.setView(VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length], cx); return true;
    }
    return false;
  }

  chips() {
    if (this.search) return [{ caps: ["enter"], label: "open" }, { caps: ["up", "down"], label: "move" }, { caps: ["tab"], label: this.search.mode === "text" ? "search names" : "search inside" }, { caps: ["escape"], label: "close" }];
    return OUTPUT_KEYS;
  }

  // ---- Drawing -----------------------------------------------------------------------

  // Index of item `i` among the scroll area's children (a header before each group).
  childOf(i) {
    let c = 0, n = 0;
    for (const g of this.groups(this.items())) { c += 1; if (i < n + g.items.length) return c + (i - n); c += g.items.length; n += g.items.length; }
    return c;
  }

  bar(t) {
    const label = { branch: this.v.ctx?.branch ?? "Branch", repo: this.v.ctx?.repo ?? "Repo", all: "All" };
    return h_flex().h(32).flex_none().px(8).gap(4).items_center().border_b(1).border_color(t.border)
      .children(VIEWS.map(w => {
        const on = this.view === w && !this.search;
        return div().id(`ov-${w}`).h(22).px(8).flex().items_center().rounded(6).cursor_pointer().text_size(11.5).max_w(150).truncate()
          .text_color(on ? t.foreground : t.muted).when(on, e => e.bg(t.raised)).hover(s => s.bg(t.hover))
          .on_click((_e, cx) => { this.search = null; this.setView(w, cx); this.v.handle.focus(); })
          .child(label[w]);
      }))
      .child(div().flex_1())
      .child(div().text_size(10.5).text_color(t.dim).child(this.data ? String(this.items().length) : ""))
      .child(this.v.button("o-search", `${ICON}/search.svg`, null, cx => this.startSearch("name", cx), t));
  }

  searchBar(t) {
    return h_flex().px(8).py(6).gap(6).items_center().border_b(1).border_color(t.border)
      .child(div().text_size(11).text_color(t.accent).child(this.search.mode === "text" ? "inside" : "name"))
      .child(div().flex_1().on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .child(Input.new(this.search.state).h(28).px(8).rounded(6).border_1().border_color(t.accent).bg(t.background).text_size(12.5)));
  }

  empty(t) {
    const h = this.here();
    const msg = this.error ? this.error
      : !this.data ? "Loading outputs…"
      : this.search ? (this.search.mode === "text" && this.search.hits === null && this.search.state.value().trim() ? "Searching…" : "Nothing matches")
      : this.view !== "all" && !h ? "This space isn't in a git repo. v shows every repo's outputs."
      : this.view === "branch" ? "No outputs for this branch yet. Agents put pages for you in its outputs folder (`outputs dir`); v shows the repo's."
      : "No outputs yet.";
    return div().p(16).text_size(12).text_color(this.error ? t.blocked : t.dim).whitespace_normal().child(msg);
  }

  render(t) {
    const items = this.items();
    if (this.sel >= items.length) this.sel = Math.max(0, items.length - 1);
    const children = [];
    let i = 0;
    for (const g of this.groups(items)) {
      children.push(this.v.section(t, g.header));
      for (const e of g.items) {
        const at = i++, on = at === this.sel;
        children.push(this.v.row(`o-${at}-${e.path}`, on, t, (ev, cx) => {
          this.sel = at;
          if (ev.click_count >= 2) this.open(e);
          this.v.handle.focus(); cx.notify();
        })
          .child(this.tile(t, e))
          .child(v_flex().flex_1().min_w(0)
            .child(h_flex().gap(6)
              .child(div().flex_1().min_w(0).truncate().text_size(12.5).when(!e.exists, x => x.line_through().text_color(t.dim)).child(e.title || e.path.split("/").pop()))
              .child(div().flex_none().text_size(10.5).text_color(t.dim).child(ago(e.at * 1000))))
            .child(div().truncate().text_size(10.5).text_color(t.dim)
              .child([this.where(e), !e.inVault ? "outside the vault (m moves it in)" : null, e.unlisted ? "not in the note" : null].filter(Boolean).join(" · "))))
          .when(on, x => x.child(h_flex().flex_none().gap(1)
            .child(this.v.button(`o-open-${at}`, `${ICON}/external.svg`, null, () => this.open(e), t))
            .child(this.v.button(`o-reveal-${at}`, `${ICON}/folder.svg`, null, () => this.reveal(e), t)))));
      }
    }
    return v_flex().flex_1().min_h(0)
      .child(this.search ? this.searchBar(t) : this.bar(t))
      .child(v_flex().id("outputs-scroll").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.v.scroll).pb(8)
        .when(!items.length, x => x.child(this.empty(t)))
        .children(children));
  }
}
