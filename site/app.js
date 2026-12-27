// App mode: the menu button and drawer, and the touch behaviour of a native app (no selection, no
// zoom, no scrolling, no rubber band). Loaded before main.js; moves the page's existing controls
// into the drawer (the same elements, so main.js's listeners and ids keep working), and registers
// the service worker. ?site=1 gives the original page back, ?embed=1 the embedded one.
(() => {
  const root = document.documentElement;
  if (!root.hasAttribute("data-app")) return;
  const base = document.currentScript?.dataset.root || "";

  // ---- the service worker (it needs https or localhost; elsewhere the page still works, online)
  if ("serviceWorker" in navigator) {
    addEventListener("load", () => navigator.serviceWorker.register(`${base}sw.js`).catch(() => {}));
  }

  // ---- the drawer
  const el = (tag, attrs = {}, ...kids) => {
    const e = Object.assign(document.createElement(tag), attrs);
    e.append(...kids);
    return e;
  };
  const btn = el("button", { id: "app-menu-btn", type: "button", title: "Menu" });
  btn.setAttribute("aria-label", "Menu");
  btn.setAttribute("aria-controls", "app-drawer");
  btn.setAttribute("aria-expanded", "false");
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  const scrim = el("div", { id: "app-scrim" });
  const close = el("button", { id: "app-close", type: "button", textContent: "\u2715" });
  close.setAttribute("aria-label", "Close menu");
  const title = document.getElementById("title");
  const top = el("div", { className: "app-top" }, title || el("h2", { textContent: "FM-1 Emulator" }), close);
  const scroll = el("div", { className: "app-scroll" });
  const drawer = el("aside", { id: "app-drawer" }, top, scroll);
  drawer.setAttribute("aria-label", "Emulator options");
  drawer.setAttribute("role", "dialog");
  drawer.inert = true;
  const toast = el("div", { id: "app-toast", role: "status" });
  toast.setAttribute("aria-live", "polite");

  // the controls move in as they are: the status line and the screen's options, then Firmware / Clock /
  // Theme / Open .fwsc, saves and MIDI (.side), then the list of the firmwares
  const status = document.getElementById("status");
  const view = document.querySelector(".view");
  const side = document.querySelector("aside.side");
  const library = document.getElementById("firmwares");
  // keyboard shortcuts on/off (off: typing in the search or elsewhere never plays notes)
  const kbd = el("label", { className: "app-kbd" });
  const kbdBox = el("input", { type: "checkbox", id: "app-kbd" });
  kbd.append(kbdBox, " Keyboard shortcuts (play notes with the keys)");
  const kbdSet = (on) => { window.fm1KeysOff = !on; kbdBox.checked = on; try { localStorage.setItem("fm1-kbd", on ? "1" : "0"); } catch {} };
  let kbdOn = true; try { kbdOn = localStorage.getItem("fm1-kbd") !== "0"; } catch {}
  kbdSet(kbdOn);
  kbdBox.addEventListener("change", () => kbdSet(kbdBox.checked));
  for (const n of [status, kbd, view, side, library]) if (n) scroll.append(n);
  const links = el("div", { className: "app-links" });
  for (const [t, h] of [["Full site", `${location.pathname}?site=1`], ["Source", "https://github.com/ChrisPatten/fm1-emu"]]) links.append(el("a", { textContent: t, href: h }));
  scroll.append(links);
  document.body.append(btn, scrim, drawer, toast);

  const set = (open) => {
    root.toggleAttribute("data-menu", open);
    btn.setAttribute("aria-expanded", String(open));
    drawer.inert = !open;
    if (open) close.focus({ preventScroll: true }); else if (document.activeElement && drawer.contains(document.activeElement)) btn.focus({ preventScroll: true });
  };
  btn.addEventListener("click", () => set(!root.hasAttribute("data-menu")));
  close.addEventListener("click", () => set(false));
  scrim.addEventListener("click", () => set(false));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && root.hasAttribute("data-menu")) set(false); });
  // choosing something to run closes the menu, so the synth is in view at once
  drawer.addEventListener("change", (e) => { if (["fw", "open", "open-saved-version"].includes(e.target.id)) set(false); });
  drawer.addEventListener("click", (e) => { if (e.target.closest?.(".cards button, #open-saved-version")) set(false); });
  // the first Start: the menu button is out of the way, so is anything in the status line's way
  document.getElementById("start")?.addEventListener("click", () => set(false));

  // news from the status line (a file ready, an error) as a note over the synth while the menu is shut
  if (status) {
    let timer = 0, last = "";
    const news = /ready|did not|not loaded|not given|not changed|needs|error|fail|cannot|can.t|unsupported|click Start/i;
    new MutationObserver(() => {
      const t = status.textContent.trim();
      if (t === last || !news.test(t)) return;
      last = t;
      toast.textContent = t;
      toast.classList.add("on");
      clearTimeout(timer);
      timer = setTimeout(() => toast.classList.remove("on"), 6000);
    }).observe(status, { childList: true, characterData: true, subtree: true });
  }

  // ---- touch: nothing selects, zooms, scrolls or pops a menu; the synth gets every finger
  const inDrawer = (t) => t instanceof Element && t.closest("#app-drawer .app-scroll");
  const fieldy = (t) => t instanceof Element && t.closest("input, textarea, select, [contenteditable]");
  const opts = { passive: false };
  for (const type of ["gesturestart", "gesturechange", "gestureend"]) addEventListener(type, (e) => e.preventDefault(), opts);   // Safari's pinch
  addEventListener("touchmove", (e) => { if (e.touches.length > 1 || !inDrawer(e.target)) e.preventDefault(); }, opts);        // pinch, and the page itself never scrolls
  let lastTap = 0;
  addEventListener("touchend", (e) => {      // a second tap in 350 ms on the synth is not a zoom
    const now = e.timeStamp;
    if (now - lastTap < 350 && !e.target.closest?.("button, a, select, label, summary, input, #app-drawer")) e.preventDefault();
    lastTap = now;
  }, opts);
  addEventListener("dblclick", (e) => { if (!fieldy(e.target)) e.preventDefault(); }, opts);
  addEventListener("contextmenu", (e) => { if (!fieldy(e.target)) e.preventDefault(); });
  addEventListener("selectstart", (e) => { if (!fieldy(e.target)) e.preventDefault(); });
  addEventListener("dragstart", (e) => { if (!fieldy(e.target)) e.preventDefault(); });
  addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, opts);            // a trackpad's pinch
  addEventListener("scroll", () => scrollTo(0, 0), { passive: true });
  // the keyboard's own zoom
  addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && ["+", "-", "=", "0"].includes(e.key)) e.preventDefault(); });
})();
