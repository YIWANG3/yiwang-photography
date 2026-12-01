// The slideshow: the whole window, one photograph at a time, on its own.
//   It starts on a photograph: each series' photographs follow in the series' order, the series named in the
//   caption. Two portraits in a row share the window when it is wider than tall. Behind each photograph the
//   same picture, enlarged, blurred and dimmed, fills the rest of the window, so nothing is ever framed by dead
//   black. Photographs drift very slowly while they are shown. Light series cross-fade from one photograph to
//   the next; dark ones go down to black and come back up.
//   Started from a series it plays that series and carries on into the next ones; started from the index it
//   plays every series in a shuffled order. It goes on until it is closed.
// Two ways to show a photograph, switched in the controls (or with F) and remembered: fit, the whole photograph
// over its own blurred light; fill, cropped from the centre to cover the window edge to edge (a pair of
// portraits takes half each).
// Controls appear when the pointer moves and go again when it rests; the caption keeps its own time and does
// not follow the pointer. Space pauses, arrows step, Escape closes. With reduced motion nothing drifts;
// photographs still fade.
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
  el.className = "cin-slide"; el.dataset.tone = s.g.tone || "light";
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
// Sizes the photographs to the window; on the first fit (or when the window has grown) it also picks the file.
function fit(el, s, pickFile = false) {
  const { gap, pad, sizes } = boxes(s.items), frame = el.querySelector(".cin-frame");
  frame.style.gap = `${gap}px`; el.style.paddingBottom = `${pad}px`;
  [...frame.children].forEach((img, k) => {
    const box = sizes[k], it = s.items[k], need = rung(it, box);
    Object.assign(img.style, { width: `${box.width}px`, height: `${box.height}px` });
    if (pickFile || need > Number(img.dataset.size || 0)) { img.dataset.size = String(need); img.src = url(it, need); }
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
async function present(s, { quick = false } = {}) {
  const seq = ++S.seq, el = build(s);
  S.run?.cancel(); // the clock stops while the next slide gets ready
  await ready(el);
  if (!S || S.seq !== seq) return;
  const stage = $("cin-stage"), old = S.el, first = !old;
  stage.append(el);
  S.el = el; S.slide = s; S.drift = [];
  const dip = !quick && !first && s.g.tone === "dark";
  const fadeIn = quick || calm() ? FADE.quick : first ? FADE.in : dip ? FADE.in : FADE.cross, delay = dip ? FADE.out * .85 : 0;
  if (old) {
    for (const o of stage.querySelectorAll(".cin-slide")) if (o !== el && o !== old) o.remove(); // a slide still leaving from before
    const away = dip ? old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE.out, easing: "ease-in", fill: "forwards" }) : null;
    const gone = () => { if (old !== S?.el) old.remove(); };
    if (away) away.finished.then(gone, gone); else setTimeout(gone, fadeIn + 50);
  }
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fadeIn, delay, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "backwards" });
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
  const run = $("cin-bar").animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: length, easing: "linear", fill: "both" });
  S.run = run;
  if (S.paused) run.pause();
  run.finished.then(() => { if (S?.run === run) step(1); }, () => {});
}

function step(d, quick = false) {
  if (!S?.slides) return;
  S.pos = (S.pos + d + S.slides.length) % S.slides.length;
  present(S.slides[S.pos], { quick });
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
  try { localStorage.setItem("cinema-mode", mode); } catch {}
  const root = $("cin");
  root.dataset.mode = mode;
  label(root.querySelector('[data-cin="mode"]'), mode === "fill" ? "Show the whole photograph" : "Fill the window", mode === "fill" ? "完整显示" : "铺满画面");
  if (S.slide) present(S.slide, { quick: true });
}
function savedMode() {
  try { const m = localStorage.getItem("cinema-mode"); if (MODES.includes(m)) return m; } catch {}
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

// --- Keeping the screen on while it plays.
async function keepAwake() {
  try { if (S && navigator.wakeLock && document.visibilityState === "visible") S.lock = await navigator.wakeLock.request("screen"); } catch {}
}
document.addEventListener("visibilitychange", () => { if (S && document.visibilityState === "visible") keepAwake(); });

// --- Starting and stopping.
export async function play({ slug = null, from = null } = {}) {
  const root = $("cin"); if (!root || S) return;
  S = { seq: 0, pos: 0, drift: [], paused: false, from, base: "", mode: savedMode() };
  root.hidden = false; root.removeAttribute("data-paused");
  document.body.dataset.cinema = "";
  root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: "ease-out" });
  label(root.querySelector('[data-cin="toggle"]'), "Pause", "暂停");
  root.dataset.mode = S.mode;
  label(root.querySelector('[data-cin="mode"]'), S.mode === "fill" ? "Show the whole photograph" : "Fill the window", S.mode === "fill" ? "完整显示" : "铺满画面");
  root.focus({ preventScroll: true });
  keepAwake(); wake();
  let d;
  try { d = await load(); } catch { close(); return; }
  if (!S) return; // closed while loading
  let series = d.series;
  const at = slug ? series.findIndex((g) => g.slug === slug) : -1;
  if (at >= 0) series = [...series.slice(at), ...series.slice(0, at)];
  else { series = [...series]; for (let i = series.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [series[i], series[j]] = [series[j], series[i]]; } }
  Object.assign(S, { base: d.base, series, pairs: wide(), slides: slidesFor(series, wide()), pos: 0 });
  present(S.slides[0]);
}

export function close({ animate = true } = {}) {
  if (!S) return;
  const s = S, root = $("cin");
  S = null;
  s.run?.cancel(); clearTimeout(s.idle);
  s.lock?.release?.().catch?.(() => {});
  const finish = () => {
    if (S) return; // started again meanwhile
    root.hidden = true; root.removeAttribute("data-awake"); root.removeAttribute("data-paused");
    $("cin-stage").replaceChildren(); $("cin-cap").getAnimations().forEach((a) => a.cancel());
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
  if (start) { e.preventDefault(); play({ slug: start.dataset.cinemaPlay || null, from: start }); return; }
  if (!S) return;
  const btn = e.target.closest("#cin [data-cin]");
  if (!btn) return;
  const what = btn.dataset.cin;
  if (what === "close") close();
  else if (what === "toggle") setPaused(!S.paused);
  else if (what === "prev") step(-1, true);
  else if (what === "next") step(1, true);
  else if (what === "mode") setMode(S.mode === "fill" ? "fit" : "fill");
  wake();
});
document.addEventListener("keydown", (e) => {
  if (!S) return;
  if (e.key === "Escape") { e.preventDefault(); close(); }
  else if (e.key === " " || e.key === "k") { if (e.target.closest?.("button") && e.key === " ") return; e.preventDefault(); setPaused(!S.paused); }
  else if (e.key === "ArrowRight") { e.preventDefault(); step(1, true); wake(); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1, true); wake(); }
  else if (e.key === "f" && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); setMode(S.mode === "fill" ? "fit" : "fill"); }
});
// On the picture itself: a click pauses or resumes; on a touch screen a tap shows or hides the controls and a
// swipe steps.
let press = null;
document.addEventListener("pointerdown", (e) => {
  if (!S || !$("cin").contains(e.target) || e.target.closest("button")) return;
  press = { x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse" };
});
document.addEventListener("pointerup", (e) => {
  if (!S || !press) return;
  const p = press, dx = e.clientX - p.x, dy = e.clientY - p.y; press = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) { step(dx < 0 ? 1 : -1, true); wake(); return; }
  if (Math.hypot(dx, dy) > 10) return;
  if (!p.touch) setPaused(!S.paused);
  else if ($("cin").hasAttribute("data-awake")) sleep();
  else wake();
});
document.addEventListener("pointermove", (e) => { if (S && e.pointerType === "mouse") wake(); });
window.addEventListener("resize", () => {
  if (!S?.slides) return;
  if (wide() !== S.pairs) { // portrait pairs come and go with the window's shape; stay on the same photograph
    const id = S.slide?.items[0].id;
    S.pairs = wide(); S.slides = slidesFor(S.series, S.pairs);
    const at = S.slides.findIndex((x) => x.items.some((it) => it.id === id));
    if (at >= 0) { S.pos = at; if (S.slide && S.slide.items.length !== S.slides[at].items.length) { present(S.slides[at], { quick: true }); return; } S.slide = S.slides[at]; }
  }
  if (S.el && S.slide) fit(S.el, S.slide);
});
// Leaving the page (Back while it plays) ends the show at once.
document.addEventListener("astro:before-swap", () => close({ animate: false }));
