// The slideshow: the whole window, one photograph at a time, on its own.
//   It starts on a photograph: each series' photographs follow in the series' order, the series named in the
//   caption. Two portraits in a row share the window when it is wider than tall. Behind each photograph the
//   same picture, enlarged, blurred and dimmed, fills the rest of the window, so nothing is ever framed by dead
//   black. Photographs drift very slowly while they are shown. Light series cross-fade from one photograph to
//   the next; dark ones go down to black and come back up.
//   Started from a series it plays that series and carries on into the next ones; started from a photograph in
//   the viewer it begins there; started from the index or the home page it plays every series in a shuffled
//   order. It goes on until it is closed.
// Two ways to show a photograph, switched in the controls (or with C) and remembered: fit (the default), the
// whole photograph over its own blurred light; fill, cropped from the centre to cover the window edge to edge (a
// pair of portraits takes half each). A photograph is only ever scaled evenly and cropped, never stretched.
// Its size is the stylesheet's, worked out from the window, so when the window changes (going full screen) the
// photograph scales with it smoothly, as a video would, instead of being resized in a jump.
// Full screen, as a video player does it: Play goes full screen at once; the button at the end of the controls,
// F, or a double click switch it; Escape first leaves full screen, then closes.
// A link starts it: ?play on a series page plays that series, anywhere else every series, whole photographs over
// their blurred light; ?play=fill fills the window instead. The link decides, not what the viewer chose last
// time. A browser goes full screen only when asked by a click or a key, so a link says how. While it plays the
// address is that link (copy it from the address bar, or with the link button); closing it takes ?play away.
// Controls appear when the pointer moves and go again when it rests; the caption keeps its own time and does
// not follow the pointer. Space pauses, arrows step. With reduced motion nothing drifts; photographs still fade.
// On a phone it is a story, as social apps show them: a bar per photograph of the series along the top, the series
// named under it; a tap on the right goes on, on the left goes back; holding pauses (and clears the screen);
// swiping sideways moves to the next or previous series, swiping down closes.
import { previewSize } from "./lightbox-image.js";
import { pageLang } from "../i18n/ui.js";
import { calm } from "./motion.js";

const HOLD = { photo: 6500, pair: 8000 }; // how long each slide stays, from the moment it starts to arrive
const FADE = { cross: 1600, out: 700, in: 1200, quick: 450 };
const IDLE = 2600; // controls and cursor go after this long without the pointer moving

let data = null; // the fetched /cinema.json, as a promise
let S = null;    // the running show
const $ = (id) => document.getElementById(id);
const zh = () => pageLang() === "zh";
const pad = (n) => String(n).padStart(2, "0");
const url = (it, size) => `${S?.base ?? ""}/${it.id}/${size}.webp`;
const portrait = (it) => it.h > it.w * 1.05;
const wide = () => innerWidth > innerHeight * 1.15;
const phone = matchMedia("(pointer: coarse) and (max-width: 940px), (pointer: coarse) and (max-height: 500px)");
const EASE = "cubic-bezier(.32, .72, 0, 1)";

function load() {
  data ??= fetch("/cinema.json").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).catch((e) => { data = null; throw e; });
  return data;
}

// --- What plays: every photograph of each series in turn (portraits in pairs on a wide window).
function slidesFor(series, pairs) {
  const out = [];
  for (const g of series) {
    for (let i = 0; i < g.items.length; i++) {
      const a = g.items[i], b = g.items[i + 1];
      if (pairs && portrait(a) && b && portrait(b)) { out.push({ g, items: [a, b], i }); i++; }
      else out.push({ g, items: [a], i });
    }
  }
  return out;
}
const holdOf = (s) => (s.items.length > 1 ? HOLD.pair : HOLD.photo);

// --- Geometry. Fit: the photographs fit the window inside a margin, with a strip kept free at the bottom for the
// caption (the slide is padded by it, so the photograph sits just above the middle); a pair shares one height.
// Fill: the window itself (a pair splits it), the photograph cropped to it from the centre.
const MODES = ["fit", "fill"];
const capRoom = () => (innerWidth <= 640 ? 0 : Math.round(Math.max(36, innerHeight * .045)));
function boxes(items) {
  if (S?.mode === "fill") {
    const gap = items.length > 1 ? 2 : 0, each = Math.round((innerWidth - gap * (items.length - 1)) / items.length);
    return { gap, pad: 0, sizes: items.map(() => ({ width: each, height: innerHeight })) };
  }
  const m = Math.max(20, Math.min(innerWidth, innerHeight) * .045), pad = capRoom();
  const w = innerWidth - 2 * m, h = innerHeight - 2 * m - pad, gap = items.length > 1 ? Math.max(12, innerWidth * .012) : 0;
  const ratios = items.map((it) => it.w / it.h), sum = ratios.reduce((a, b) => a + b, 0);
  const height = Math.min(h, (w - gap) / sum);
  return { gap, pad, sizes: ratios.map((r) => ({ width: Math.round(height * r), height: Math.round(height) })) };
}
// The file to fetch: big enough for the photograph as drawn, which in fill mode is larger than its box.
function rung(it, box) {
  if (S?.mode !== "fill") return previewSize(it, box.width, box.height, window.devicePixelRatio);
  const k = Math.max(box.width / it.w, box.height / it.h), need = Math.max(it.w, it.h) * k * Math.min(window.devicePixelRatio || 1, 2);
  const sizes = it.sizes.filter((s) => s <= 3200);
  return sizes.find((s) => s >= need) ?? sizes.at(-1) ?? it.sizes[0];
}

function build(s) {
  const el = document.createElement("div");
  el.className = "cin-slide"; el.dataset.tone = s.g.tone || "light"; el.dataset.mode = S.mode; // kept while it leaves, whatever comes next
  const lead = s.items[0];
  const amb = new Image(); amb.className = "cin-amb"; amb.alt = ""; amb.decoding = "async"; amb.src = url(lead, lead.sizes[0]);
  const frame = document.createElement("div"); frame.className = "cin-frame";
  for (const it of s.items) {
    const img = new Image(); img.className = "cin-ph"; img.decoding = "async"; img.draggable = false;
    img.alt = [(zh() && s.g.title_zh) || s.g.title, (zh() && it.p_zh) || it.p].filter(Boolean).join(", ");
    frame.append(img);
  }
  el.append(amb, frame);
  fit(el, s, true);
  return el;
}
// Gives the stylesheet the photographs' shapes (it sizes them from the window: .cin-slide[data-mode]) and picks
// the file. On the first fit it sets the file; later (the window has grown) a sharper one replaces it once it is
// ready, so the picture never blanks.
function fit(el, s, first = false) {
  const { sizes } = boxes(s.items), frame = el.querySelector(".cin-frame");
  frame.style.setProperty("--n", String(s.items.length));
  frame.style.setProperty("--sum", s.items.reduce((a, it) => a + it.w / it.h, 0).toFixed(5));
  [...frame.children].forEach((img, k) => {
    const it = s.items[k], need = rung(it, sizes[k]);
    img.style.setProperty("--ar", (it.w / it.h).toFixed(5));
    if (first) { img.dataset.size = String(need); img.src = url(it, need); return; }
    if (need <= Number(img.dataset.size || 0)) return;
    img.dataset.size = String(need);
    const sharper = new Image(); sharper.src = url(it, need);
    sharper.decode().then(() => { if (img.dataset.size === String(need)) img.src = sharper.src; }, () => {});
  });
}
function ready(el) {
  const imgs = [...el.querySelectorAll("img")];
  const all = Promise.all(imgs.map((img) => img.decode().catch(() => {})));
  return Promise.race([all, new Promise((r) => setTimeout(r, 12000))]);
}
// Warm the files of the slide after this one, so it is ready when its turn comes.
function prefetch(s) {
  if (!s) return;
  new Image().src = url(s.items[0], s.items[0].sizes[0]);
  const { sizes } = boxes(s.items);
  s.items.forEach((it, k) => { new Image().src = url(it, rung(it, sizes[k])); });
}

// --- Showing a slide. The one leaving keeps drifting while it fades, so it never jumps back to where it began.
// slide: -1 or 1 when moving to another series by a swipe: the next one slides in from that side.
async function present(s, { quick = false, slide = 0 } = {}) {
  const seq = ++S.seq, el = build(s);
  S.run?.cancel(); // the clock stops while the next slide gets ready
  await ready(el);
  if (!S || S.seq !== seq) return;
  const stage = $("cin-stage"), old = S.el, first = !old;
  stage.append(el);
  S.el = el; S.slide = s; S.drift = [];
  if (S.story) chapters(s);
  const move = slide && old && !calm();
  const dip = !quick && !move && !first && s.g.tone === "dark";
  const fadeIn = quick || calm() ? FADE.quick : first ? FADE.in : dip ? FADE.in : FADE.cross, delay = dip ? FADE.out * .85 : 0;
  const arrive = move
    ? el.animate([{ transform: `translateX(${slide * 100}%)` }, { transform: "none" }], { duration: 460, easing: EASE })
    : el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fadeIn, delay, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "backwards" });
  if (old) {
    for (const o of stage.querySelectorAll(".cin-slide")) if (o !== el && o !== old) o.remove(); // a slide still leaving from before
    if (move) old.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${-slide * 35}%)`, opacity: .3 }], { duration: 460, easing: EASE, fill: "forwards" });
    else if (dip) old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE.out, easing: "ease-in", fill: "forwards" });
    // Gone only once the new one is fully in, so there is never a moment with nothing on screen.
    const gone = () => { if (old !== S?.el) old.remove(); };
    arrive.finished.then(gone, gone);
  }
  drift(el, s, delay);
  caption(s, delay);
  schedule(holdOf(s) + delay);
  prefetch(S.slides[(S.pos + 1) % S.slides.length]);
}

// Photographs drift: a slow push in, leaning one way or the other from slide to slide. The blurred light behind
// drifts the other way. Long enough to outlast the fade into the next slide.
function drift(el, s, delay) {
  if (calm()) return;
  const total = holdOf(s) + delay + FADE.cross * 2, lean = S.seq % 2 ? 1 : -1;
  const opts = { duration: total, easing: "cubic-bezier(.3, .1, .3, 1)", fill: "both" };
  S.drift.push(
    el.querySelector(".cin-amb").animate([{ transform: "scale(1.2)" }, { transform: `scale(1.32) translate(${-lean * 1.5}%, ${lean * .8}%)` }], opts),
    el.querySelector(".cin-frame").animate([{ transform: "scale(1)" }, { transform: `scale(1.04) translate(${lean * .6}%, ${-lean * .35}%)` }], opts),
  );
  if (S.paused) for (const a of S.drift) a.pause();
}

// The caption: series, number, place and exposure, in at the start of each photograph and out again after a
// few seconds.
function caption(s, delay) {
  const cap = $("cin-cap"), [t, d] = cap.children;
  cap.getAnimations().forEach((a) => a.cancel());
  const g = s.g, n = s.items.length > 1 ? `${pad(s.i + 1)}–${pad(s.i + 2)}` : pad(s.i + 1);
  t.textContent = `${(zh() && g.title_zh) || g.title} · ${n} / ${pad(g.items.length)}`;
  const it = s.items[0];
  d.textContent = s.items.length > 1 ? ((zh() && it.p_zh) || it.p || "") : [(zh() && it.p_zh) || it.p, it.x].filter(Boolean).join(" · ");
  const hold = Math.min(5200, holdOf(s) - 800);
  const a = cap.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none", offset: 900 / hold }, { opacity: 1, transform: "none", offset: 1 - 900 / hold }, { opacity: 0, transform: "none" }],
    { duration: hold, delay: delay + 700, easing: "ease-in-out", fill: "both" });
  if (S.paused) a.pause();
}

// The clock: the progress line along the bottom is the timer. When it is full, the next slide comes.
function schedule(length) {
  S.run?.cancel();
  const bar = (S.story && S.segFill) || $("cin-bar"); // a story's clock is its photograph's own bar
  const run = bar.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: length, easing: "linear", fill: "both" });
  S.run = run;
  if (S.paused) run.pause();
  run.finished.then(() => { if (S?.run === run) step(1); }, () => {});
}

function step(d, quick = false) {
  if (!S?.slides) return;
  S.pos = (S.pos + d + S.slides.length) % S.slides.length;
  present(S.slides[S.pos], { quick });
}
// To the first photograph of the next (or previous) series.
function jump(d) {
  if (!S?.slides) return;
  const k = S.series.indexOf(S.slides[S.pos].g), g = S.series[(k + d + S.series.length) % S.series.length];
  S.pos = S.slides.findIndex((x) => x.g === g);
  present(S.slides[S.pos], { slide: d });
}

// --- A story's bars and heading: one bar per photograph of the series (full for those seen, filling for the one
// on screen), and the series named under them.
function chapters(s) {
  const segs = $("cin-segs"), head = $("cin-head"), mine = S.slides.filter((x) => x.g === s.g), k = mine.indexOf(s);
  if (S.chapter !== s.g) {
    S.chapter = s.g;
    segs.replaceChildren(...mine.map(() => { const i = document.createElement("i"); i.append(document.createElement("b")); return i; }));
    const [t, m] = head.children;
    t.textContent = (zh() && s.g.title_zh) || s.g.title;
    m.textContent = [(zh() && s.g.place_zh) || s.g.place, s.g.year].filter(Boolean).join(" · ");
  }
  [...segs.children].forEach((i, n) => i.toggleAttribute("data-done", n < k));
  S.segFill = segs.children[k]?.firstElementChild ?? null;
}

function setPaused(p) {
  if (!S) return;
  S.paused = p;
  const root = $("cin");
  root.toggleAttribute("data-paused", p);
  for (const a of [S.run, ...S.drift, ...$("cin-cap").getAnimations()]) a?.[p ? "pause" : "play"]();
  label(root.querySelector('[data-cin="toggle"]'), p ? "Play" : "Pause", p ? "播放" : "暂停");
  wake();
}
// Fit or fill. The photograph on screen is shown again the new way, cross-fading, and the choice is kept for
// next time.
function setMode(mode) {
  if (!S || !MODES.includes(mode)) return;
  S.mode = mode;
  try { localStorage.setItem("slideshow-mode", mode); } catch {}
  const root = $("cin");
  root.dataset.mode = mode;
  label(root.querySelector('[data-cin="mode"]'), mode === "fill" ? "Show the whole photograph (C)" : "Fill the window (C)", mode === "fill" ? "完整显示 (C)" : "铺满画面 (C)");
  address();
  if (S.slide) present(S.slide, { quick: true });
}

// --- The link to the show: this page with ?play (and =fill when that is how it is shown). Other parameters stay;
// a photograph's #id does not, since the show starts from the beginning.
function linkTo(on) {
  const q = new URLSearchParams(location.search);
  q.delete("play");
  let search = q.toString();
  if (on) search = (search ? `${search}&` : "") + (S?.mode === "fill" ? "play=fill" : "play");
  return location.pathname + (search ? `?${search}` : "");
}
// A place's photographs have no address of their own (?play there would mean every series): the address stays.
function address() { if (S && !S.place) history.replaceState(history.state, "", linkTo(true)); }
async function share() {
  const url = location.origin + linkTo(true), title = document.title;
  if (navigator.share && matchMedia("(hover: none)").matches) { try { await navigator.share({ title, url }); return; } catch (e) { if (e?.name === "AbortError") return; } }
  let ok = false;
  try { await navigator.clipboard.writeText(url); ok = true; } catch {}
  toast(ok ? (zh() ? "链接已复制" : "Link copied") : url);
}
let toastTimer = 0;
function toast(text, length = 1800) {
  const el = $("cin-toast"); if (!el) return;
  el.textContent = text; el.setAttribute("data-on", "");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.removeAttribute("data-on"), length);
}
// Arriving at a link with ?play: the show starts at once, with this series if the page is one. Full screen
// needs a click or a key first, so it says how.
function fromAddress() {
  const q = new URLSearchParams(location.search);
  if (!q.has("play") || S) return;
  const own = document.querySelector('main [data-cinema-play]:not([data-cinema-play=""])');
  play({ slug: own?.dataset.cinemaPlay || null, from: own, mode: q.get("play") === "fill" ? "fill" : "fit" });
  if (canFs() && matchMedia("(hover: hover)").matches) setTimeout(() => { if (S && !fsElement()) toast(zh() ? "按 F 或双击画面进入全屏" : "Press F or double-click for full screen", 3200); }, 900);
}
document.addEventListener("astro:page-load", fromAddress);
document.addEventListener("cinema:play", (e) => play({ full: true, ...(e.detail ?? {}) })); // the viewer's play button: a click
function savedMode() {
  try { const m = localStorage.getItem("slideshow-mode"); if (MODES.includes(m)) return m; } catch {}
  return "fit";
}
// A button whose name changes: both languages are kept, as the layout's language switch expects.
function label(btn, en, z) {
  if (!btn) return;
  btn.dataset.enAriaLabel = en; btn.dataset.zhAriaLabel = z;
  btn.setAttribute("aria-label", zh() ? z : en);
}

// --- Controls and the cursor show while the pointer moves.
function wake() {
  if (!S) return;
  const root = $("cin");
  root.setAttribute("data-awake", "");
  clearTimeout(S.idle);
  S.idle = setTimeout(function rest() {
    if (!S) return;
    if (S.paused || root.querySelector(".cin-ctl:hover")) { S.idle = setTimeout(rest, IDLE); return; }
    root.removeAttribute("data-awake");
  }, IDLE);
}
function sleep() { clearTimeout(S?.idle); $("cin")?.removeAttribute("data-awake"); }

// --- Full screen. Leaving it (Escape, or the browser's own way) keeps the show playing in the window.
const fsElement = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null;
const canFs = () => { const el = $("cin"); return !!(el?.requestFullscreen || el?.webkitRequestFullscreen); };
function enterFs() {
  const el = $("cin"), req = el?.requestFullscreen ?? el?.webkitRequestFullscreen;
  try { const p = req?.call(el, { navigationUI: "hide" }); p?.catch?.(() => {}); } catch {}
}
function exitFs() {
  const exit = document.exitFullscreen ?? document.webkitExitFullscreen;
  if (fsElement()) { try { const p = exit?.call(document); p?.catch?.(() => {}); } catch {} }
}
function toggleFs() { if (fsElement()) exitFs(); else enterFs(); }
function onFs() {
  const on = !!fsElement(), root = $("cin");
  root?.toggleAttribute("data-fs", on);
  label(root?.querySelector('[data-cin="fs"]'), on ? "Exit full screen (F)" : "Full screen (F)", on ? "退出全屏 (F)" : "全屏 (F)");
}
document.addEventListener("fullscreenchange", onFs);
document.addEventListener("webkitfullscreenchange", onFs);

// --- Keeping the screen on while it plays.
async function keepAwake() {
  try { if (S && navigator.wakeLock && document.visibilityState === "visible") S.lock = await navigator.wakeLock.request("screen"); } catch {}
}
document.addEventListener("visibilitychange", () => { if (S && document.visibilityState === "visible") keepAwake(); });

// --- Starting and stopping.
// full: go full screen at once (only from a click: a browser refuses it otherwise).
// ids: just these photographs (the map's photographs at a place), in the site's order, round and round.
// place: started from the map, which has no ?play address of its own.
export async function play({ slug = null, from = null, mode = null, photo = null, full = false, ids = null, place = false } = {}) {
  const root = $("cin"); if (!root || S) return;
  S = { seq: 0, pos: 0, drift: [], paused: false, from, base: "", mode: MODES.includes(mode) ? mode : savedMode(), path: location.pathname, story: phone.matches, place: place || !!ids?.length };
  address();
  root.hidden = false; root.removeAttribute("data-paused");
  root.toggleAttribute("data-nolink", S.place);
  root.toggleAttribute("data-story", S.story);
  root.toggleAttribute("data-nofs", !canFs()); onFs();
  if (full) enterFs(); // still inside the click that asked for it
  document.body.dataset.cinema = "";
  root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: "ease-out" });
  label(root.querySelector('[data-cin="toggle"]'), "Pause", "暂停");
  root.dataset.mode = S.mode;
  label(root.querySelector('[data-cin="mode"]'), S.mode === "fill" ? "Show the whole photograph (C)" : "Fill the window (C)", S.mode === "fill" ? "完整显示 (C)" : "铺满画面 (C)");
  root.focus({ preventScroll: true });
  keepAwake(); wake();
  let d;
  try { d = await load(); } catch { close(); return; }
  if (!S) return; // closed while loading
  let series = d.series;
  if (ids?.length) {
    const want = new Set(ids);
    series = series.map((g) => ({ ...g, items: g.items.filter((it) => want.has(it.id)) })).filter((g) => g.items.length);
    if (!series.length) { close(); return; }
  }
  // From a photograph (the viewer's play button): its series first, opened at it.
  const at = photo ? series.findIndex((g) => g.items.some((it) => it.id === photo)) : slug ? series.findIndex((g) => g.slug === slug) : -1;
  if (at >= 0) series = [...series.slice(at), ...series.slice(0, at)];
  else if (ids?.length) { /* a place's photographs: as they are */ }
  else { series = [...series]; for (let i = series.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [series[i], series[j]] = [series[j], series[i]]; } }
  Object.assign(S, { base: d.base, series, pairs: wide(), slides: slidesFor(series, wide()), pos: 0 });
  if (photo) S.pos = Math.max(0, S.slides.findIndex((x) => x.items.some((it) => it.id === photo)));
  present(S.slides[S.pos]);
}

export function close({ animate = true } = {}) {
  if (!S) return;
  const s = S, root = $("cin");
  S = null;
  if (location.pathname === s.path) history.replaceState(history.state, "", linkTo(false)); // not when Back has already left the page
  s.run?.cancel(); clearTimeout(s.idle); clearTimeout(clickTimer); clearTimeout(touch?.hold); touch = null;
  s.lock?.release?.().catch?.(() => {});
  exitFs();
  const finish = () => {
    if (S) return; // started again meanwhile
    root.hidden = true; for (const a of ["data-awake", "data-paused", "data-story", "data-holding"]) root.removeAttribute(a);
    $("cin-stage").replaceChildren(); $("cin-stage").style.transform = ""; $("cin-segs").replaceChildren();
    $("cin-cap").getAnimations().forEach((a) => a.cancel());
    delete document.body.dataset.cinema;
    if (s.from?.isConnected) s.from.focus({ preventScroll: true });
  };
  if (!animate) return finish();
  const a = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, easing: "ease-in", fill: "forwards" });
  a.finished.then(() => { finish(); a.cancel(); }, finish);
}

// --- Input.
document.addEventListener("click", (e) => {
  const start = e.target.closest("[data-cinema-play]");
  if (start) { e.preventDefault(); play({ slug: start.dataset.cinemaPlay || null, from: start, full: true }); return; }
  if (!S) return;
  const btn = e.target.closest("#cin [data-cin]");
  if (!btn) return;
  const what = btn.dataset.cin;
  if (what === "close") close();
  else if (what === "toggle") setPaused(!S.paused);
  else if (what === "prev") step(-1, true);
  else if (what === "next") step(1, true);
  else if (what === "mode") setMode(S.mode === "fill" ? "fit" : "fill");
  else if (what === "link") share();
  else if (what === "fs") toggleFs();
  wake();
});
document.addEventListener("keydown", (e) => {
  if (!S || e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "escape") { e.preventDefault(); if (fsElement()) exitFs(); else close(); }
  else if (key === " " || key === "k") { if (e.target.closest?.("button") && key === " ") return; e.preventDefault(); setPaused(!S.paused); }
  else if (key === "arrowright") { e.preventDefault(); step(1, true); wake(); }
  else if (key === "arrowleft") { e.preventDefault(); step(-1, true); wake(); }
  else if (key === "f") { e.preventDefault(); toggleFs(); }
  else if (key === "c") { e.preventDefault(); setMode(S.mode === "fill" ? "fit" : "fill"); }
});
// On the picture itself: a click pauses or resumes and a double click switches full screen (the click waits a
// moment to see whether a second one follows); on a touch screen a tap shows or hides the controls and a swipe
// steps.
let press = null, clickTimer = 0, touch = null;
document.addEventListener("pointerdown", (e) => {
  if (!S || !$("cin").contains(e.target) || e.target.closest("button")) return;
  if (S.story) return storyDown(e);
  press = { x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse" };
});
document.addEventListener("pointerup", (e) => {
  if (S?.story) return storyUp(e);
  if (!S || !press) return;
  const p = press, dx = e.clientX - p.x, dy = e.clientY - p.y; press = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) { step(dx < 0 ? 1 : -1, true); wake(); return; }
  if (Math.hypot(dx, dy) > 10) return;
  if (p.touch) { if ($("cin").hasAttribute("data-awake")) sleep(); else wake(); return; }
  if (clickTimer) { clearTimeout(clickTimer); clickTimer = 0; toggleFs(); return; }
  clickTimer = setTimeout(() => { clickTimer = 0; setPaused(!S?.paused); }, 240);
});
document.addEventListener("pointermove", (e) => { if (S?.story) storyMove(e); else if (S && e.pointerType === "mouse") wake(); });
document.addEventListener("pointercancel", (e) => { if (S?.story) storyUp(e, true); });
document.addEventListener("contextmenu", (e) => { if (S?.story && $("cin").contains(e.target)) e.preventDefault(); }); // a long press pauses

// A story by touch. Holding pauses and clears the screen until let go. A drag decides its way in the first few
// pixels: down carries the story with the finger and closes it when far enough, sideways changes series. A tap
// goes on, or back when on the left third.
function storyDown(e) {
  clearTimeout(touch?.hold);
  touch = { id: e.pointerId, x: e.clientX, y: e.clientY, way: null, holding: false };
  touch.hold = setTimeout(() => {
    if (!touch || touch.way) return;
    touch.holding = true; $("cin").setAttribute("data-holding", ""); setPaused(true);
  }, 220);
}
function storyMove(e) {
  if (!touch || e.pointerId !== touch.id || touch.holding) return;
  const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
  if (!touch.way && Math.hypot(dx, dy) > 10) { touch.way = Math.abs(dy) > Math.abs(dx) ? "y" : "x"; clearTimeout(touch.hold); }
  if (touch.way === "y" && !calm()) $("cin-stage").style.transform = `translateY(${Math.max(0, dy)}px) scale(${1 - Math.min(Math.max(0, dy) / innerHeight, 1) * .12})`;
}
function storyUp(e, cancelled = false) {
  if (!touch || e.pointerId !== touch.id) return;
  const t = touch, dx = e.clientX - t.x, dy = e.clientY - t.y, stage = $("cin-stage");
  touch = null; clearTimeout(t.hold);
  const back = () => {
    const was = getComputedStyle(stage).transform; stage.style.transform = "";
    if (was && was !== "none") stage.animate([{ transform: was }, { transform: "none" }], { duration: 280, easing: EASE });
  };
  if (t.holding) { $("cin").removeAttribute("data-holding"); setPaused(false); return; }
  if (cancelled) return back();
  if (t.way === "y") return dy > 110 ? close() : back();
  if (t.way === "x") return Math.abs(dx) > 50 ? jump(dx < 0 ? 1 : -1) : undefined;
  step(t.x < innerWidth * .3 ? -1 : 1, true);
}
// The stylesheet already scales the photograph with the window; once the window has settled, a sharper file is
// fetched if it now needs one, and portrait pairs come or go with the window's shape.
let resizeTimer = 0;
window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(settle, 220); });
function settle() {
  if (!S?.slides) return;
  if (wide() !== S.pairs) { // portrait pairs come and go with the window's shape; stay on the same photograph
    const id = S.slide?.items[0].id;
    S.pairs = wide(); S.slides = slidesFor(S.series, S.pairs);
    const at = S.slides.findIndex((x) => x.items.some((it) => it.id === id));
    if (at >= 0) { S.pos = at; if (S.slide && S.slide.items.length !== S.slides[at].items.length) { present(S.slides[at], { quick: true }); return; } S.slide = S.slides[at]; }
  }
  if (S.el && S.slide) fit(S.el, S.slide);
}
// Leaving the page (Back while it plays) ends the show at once.
document.addEventListener("astro:before-swap", () => close({ animate: false }));
