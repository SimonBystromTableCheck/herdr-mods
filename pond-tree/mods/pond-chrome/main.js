import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex, Popup, Popover } from "gpui-base";
import { theme, run, props, window, shared, setShared, updates, layout, agents, openOverlay, checking, exec, appHome, readTextFile } from "herdr";
import { find, narrow } from "./layout.js";
import { usageDays, usagePlace } from "./token-usage.js";
import { usageDetails, usageSpark } from "./usage-card.js";
import { duckMood } from "./duck.js";
import { recordSessionNames } from "./history-names.js";

const logoSrc = () => agents().some(a => a.status === "working")
  ? "mods/pond-chrome/harness-logo-fade.webp"
  : "mods/pond-chrome/harness-logo-bob.webp";

const RAIL = 52;

/** To the rail (on macOS wide enough for the traffic lights), or back to the width it had. */
function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 268) : window()?.platform === "macos" ? 76 : RAIL });
}

export default class WorkspaceChrome extends View {
  init(_props, cx) {
    // The footer copy keeps the routing button's state; the header copy remembers renamed Claude sessions for the
    // History window (pond-history).
    if (props()?.footer) { if (!checking()) this.watchRouting(cx); return; }
    if (checking()) return;
    recordSessionNames();
    cx.timer.every(5000, () => recordSessionNames());
  }

  /**
   * The routing button's state, from the route telemetry (mods/agent-chat/model/route_telemetry.py status): routes under
   * way, and hits and misses since the Routing window (pond-routing) was last opened (shared "routing.seenAt", which
   * it sets). Asked every 30 s, every 5 s while a route runs, and at once when the window is opened; not while hidden.
   */
  watchRouting(cx) {
    this.routing = null; this.routingAt = 0; this.routingSeen = undefined;
    // The button shows when agent-chat has routing (its telemetry script). It opens the Routing window once that
    // (mods/pond-routing) and the /route skill are installed, else agent-chat's Set up routing wizard. Looked for at
    // start and every 30 s, so installing either changes it.
    this.routingInstalled = false; this.routingReady = false; this.installedAt = 0;
    const lookForRouting = (cx) => {
      this.installedAt = Date.now();
      cx.spawn(async (cx) => {
        // readTextFile resolves null for a missing file (it doesn't reject).
        const has = async path => (await readTextFile(`${appHome()}/${path}`).catch(() => null)) !== null;
        const installed = await has("mods/agent-chat/model/route_telemetry.py");
        const dir = await exec("sh", ["-c", 'printf %s "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"']).then(r => r.stdout.trim(), () => null);
        const skill = dir ? (await readTextFile(`${dir}/skills/route/SKILL.md`).catch(() => null)) !== null : false;
        const ready = installed && skill && (await has("mods/pond-routing/mod.json"));
        if (installed !== this.routingInstalled || ready !== this.routingReady) {
          this.routingInstalled = installed; this.routingReady = ready; this.routingAt = 0; cx.notify();
        }
      });
    };
    lookForRouting(cx);
    const poll = (cx) => {
      if (Date.now() - this.installedAt > 30000) lookForRouting(cx);
      if (!this.routingReady) return;
      const seen = shared("routing.seenAt") ?? null;
      const due = Date.now() - this.routingAt > ((this.routing?.running ?? 0) > 0 ? 5000 : 30000);
      if (this.routingBusy || window()?.visible === false || (!due && seen === this.routingSeen)) return;
      this.routingBusy = true; this.routingAt = Date.now(); this.routingSeen = seen;
      cx.spawn(async (cx) => {
        try {
          const args = ["-I", `${appHome()}/mods/agent-chat/model/route_telemetry.py`, "status", ...(seen ? ["--since", seen] : [])];
          const r = await exec("python3", args, { timeout: 20000 });
          const { at: _at, ...next } = r.code === 0 ? JSON.parse(r.stdout) : {};
          const value = r.code === 0 ? next : null;
          if (JSON.stringify(value) !== JSON.stringify(this.routing)) { this.routing = value; cx.notify(); }
        } catch {} finally { this.routingBusy = false; }
      });
    };
    poll(cx);
    cx.timer.every(2000, poll);
  }

  /** The Routing window, or agent-chat's Set up routing wizard while the window or the /route skill is missing. */
  openRouting() {
    if (this.routingReady) run("mod.open", { name: "pond-routing" });
    else openOverlay({ mod: "agent-chat", kind: "dialog", width: 580, height: 640, props: { routingSetup: true } });
  }

  /** The footer's routing button: opens the Routing window; a spinner while a route runs, else misses or a green dot. */
  routeButton(t, size) {
    const s = this.routingReady ? this.routing ?? {} : {}, n = s.routes ?? 0, misses = s.misses ?? 0, running = (s.running ?? 0) > 0;
    const tip = !this.routingReady ? "Routing · set up" : running ? `Routing · ${s.running} running` : misses ? `Routing · ${misses} of ${n} missed since you looked`
      : n ? `Routing · ${s.hits} of ${n} hit since you looked` : "Routing";
    return div().id("routing").relative().size(size).flex_none().flex().items_center().justify_center().rounded(7).cursor_pointer()
      .text_color(running ? t.working : t.muted).hover(st => st.bg(t.hover).text_color(t.foreground)).tooltip(tip)
      .on_click(() => this.openRouting())
      .child(svg("mods/pond-chrome/icons/route.svg").size(15))
      .when(!this.routingReady, el => el.child(div().absolute().top(3).right(3).size(6).rounded_full().bg(t.accent)))
      .when(running, el => el.child(svg("mods/pond-chrome/icons/spinner.svg").absolute().top(1).left(1).size(size - 2).text_color(t.working).spin(1100)))
      .when(!running && misses > 0, el => el.child(div().absolute().top(0).right(-2).min_w(14).h(14).px(3).flex().items_center().justify_center()
        .rounded(7).bg("#dc3c3d").border_2().border_color(t.surface).text_size(8.5).font_semibold().text_color("#ffffff").child(String(misses))))
      .when(!running && !misses && n > 0, el => el.child(div().absolute().top(3).right(3).size(6).rounded_full().bg("#0aac23")));
  }

  button(id, label, action, size = 26, tip = null) {
    const t = theme();
    return div().id(id).size(size).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .when(Boolean(tip), el => el.tooltip(tip))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(label);
  }
  /**
   * Usage in the footer, at its right end, from the sidebar's shared reading: seven days of columns and today's tokens.
   * Resting on it a moment hangs the two-week card beside the sidebar, `edge` px away (the footer's padding), level
   * with it.
   */
  usage(t, edge) {
    const state = shared("usage.tokens");
    const days = (this.usageMemo = usageDays(state, this.usageMemo)).days;
    return div().id("usage-footer").relative().flex_none()
      .on_hover((on, cx) => {
        this.usageTimer?.cancel();
        if (on) this.usageTimer = cx.timer.after(450, cx => { this.usageOpen = true; cx.notify(); });
        else if (this.usageOpen) { this.usageOpen = false; cx.notify(); }
      })
      .child(usageSpark(t, days, { icon: "mods/pond-chrome/icons/coins.svg" }))
      .child(Popup.new("usage-footer-card", div()).absolute().top(-1).right(-1).size(1)
        .when(Boolean(this.usageOpen), pop => pop.content(div().pl(edge)
          .child(usageDetails(t, days, { icon: "mods/pond-chrome/icons/coins.svg", errors: state?.errors })))));
  }

  /**
   * The folded footer: one gear (with the update dot when an update is ready) that opens a small menu beside the rail
   * with what the open footer shows side by side: Settings, Add machine and Pond settings. A pick, a press outside
   * or Escape closes it.
   */
  railMenu(t, ready, actions) {
    const item = (id, icon, name, action, extra = null) => h_flex().id(`rail-menu-${id}`).h(30).px(8).gap(10).items_center().rounded(6)
      .cursor_pointer().hover(s => s.bg(t.hover))
      .on_click((e, cx) => { this.menuOpen = false; cx.notify(); action(e, cx); })
      .child(svg(`mods/pond-chrome/icons/${icon}.svg`).size(15).flex_none().text_color(t.muted))
      .child(div().flex_1().text_size(13).text_color(t.foreground).child(name))
      .when(Boolean(extra), el => el.child(extra));
    const gear = div().id("rail-gear").relative().size(28).flex().items_center().justify_center().rounded(7).cursor_pointer()
      .bg(this.menuOpen ? t.hover : "#00000000").text_color(this.menuOpen ? t.foreground : t.muted)
      .hover(s => s.bg(t.hover).text_color(t.foreground)).tooltip(ready ? "Settings · update ready" : "Settings")
      .child(svg("mods/pond-chrome/icons/settings.svg").size(15))
      .when(ready, el => el.child(div().absolute().top(3).right(3).size(6).rounded_full().bg(t.accent)));
    return Popover.new("rail-menu").open(Boolean(this.menuOpen)).anchor("bottom_left")
      .on_open_change((open, cx) => { this.menuOpen = open; cx.notify(); })
      .trigger(gear)
      .content(v_flex().w(210).ml(40).mb(-34).p(5).gap(1).rounded(9).border_1().border_color(t.border).bg(t.popover ?? t.raised).shadow_md()
        .child(item("settings", "settings", "Settings", actions.settings, ready
          ? h_flex().gap(5).items_center().child(div().size(6).rounded_full().bg(t.accent)).child(div().text_size(11).text_color(t.dim).child("update"))
          : null))
        .child(item("machine", "server", "Add machine", actions.machine))
        .child(item("pond", "settings", "Pond settings", actions.pond))
        .when(this.routingInstalled, el => el.child(item("routing", "route", "Routing", actions.routing))));
  }

  render() {
    const t = theme();
    const collapsed = narrow();
    if (props()?.footer) {
      const size = collapsed ? 24 : 28;
      const icon = (id, name, tip, action, dot = false) => div().id(id).relative().size(size).flex_none().flex().items_center().justify_center()
        .rounded(7).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().tooltip(tip)
        .on_click(action).child(svg(`mods/pond-chrome/icons/${name}.svg`).size(15))
        .when(dot, el => el.child(div().absolute().top(3).right(3).size(6).rounded_full().bg(t.accent)));
      const ready = Boolean(updates().app.ready);
      const actions = {
        settings: () => run("app.settings"),
        machine: () => run("mod.open", { name: "machine-add" }),
        pond: () => openOverlay({ mod: "pond-settings", kind: "dialog", width: 640, height: 600 }),
        routing: () => this.openRouting(),
      };
      if (collapsed) return h_flex().size_full().bg(t.surface).items_center().justify_center().child(this.railMenu(t, ready, actions));
      const gear = icon("settings", "settings", ready ? "Settings · update ready" : "Settings", actions.settings, ready);
      const machine = icon("machine", "server", "Add machine", actions.machine);
      // Pond settings (mods/pond-settings: every pond mod's version and updates), shown by the mascot.
      const pond = div().id("pond-settings").size(size).flex_none().flex().items_center().justify_center().rounded(7)
        .hover(s => s.bg(t.hover)).cursor_pointer().tooltip("Pond settings").on_click(actions.pond)
        .child(div().w(15).h(14).relative().overflow_hidden()
          .child(div().absolute().left(-7).top(0).child(duckMood("content", 14, { still: true }))));
      return h_flex().size_full().bg(t.surface).items_center().gap(2).px(12).child(gear).child(machine).child(pond).when(this.routingInstalled, el => el.child(this.routeButton(t, size)))
        .when(usagePlace(shared("harness.usage")) === "footer", el => el.child(div().flex_1()).child(this.usage(t, 12)));
    }
    return h_flex().size_full().bg(t.surface).pl(collapsed ? 6 : 12).pr(10).gap(4).items_center().text_size(13.5)
      .when(collapsed, el => el.pl(0).pr(0).justify_center().child(this.button("sidebar-expand", svg("mods/pond-chrome/icons/sidebar.svg").size(15), toggleSidebar, 28, "Expand sidebar").cursor_pointer()))
      .when(window()?.platform === "macos" && !collapsed, el => el.pl(76))
      // The original header's logo tile, with the duck in it and Pond beside it.
      .when(!collapsed, el => el.child(h_flex().flex_none().gap(8).items_center()
        // Herdr's 20px logo square, the duck centred with the same breathing room as the app's mark.
        .child(div().size(20).flex_none().flex().items_center().justify_center()
          .child(div().w(15).h(14).relative().overflow_hidden()
            .child(div().absolute().left(-7).top(0).child(duckMood("content", 14, { still: true })))))
        .child(div().text_size(14).font_bold().text_color(t.foreground).child("Pond"))))
      .when(!collapsed, el => el.child(div().flex_1()))
      .when(!collapsed, el => el.child(this.button("history", svg("mods/pond-chrome/icons/history.svg").size(15), () => run("mod.open", { name: "pond-history" }), 26, "Session history")))
      .when(!collapsed, el => el.child(this.button("search", svg("mods/pond-chrome/icons/search.svg").size(15), () => run("mod.open", { name: "picker" }))))
      .when(!collapsed, el => el.child(this.button("sidebar-toggle", svg("mods/pond-chrome/icons/sidebar.svg").size(15), toggleSidebar)));
  }
}
