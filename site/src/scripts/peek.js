// A look before going: on a wide screen, resting the pointer on a series in the index pops up a small picture of
// its cover beside the name. Moving down the list, the picture follows the pointer and changes in place; leaving
// the list puts it away. The page itself never changes. Nothing appears until a name has been rested on for a
// moment, so running the pointer past the list does not flash pictures.
import { calm } from "./motion.js";

const REST = 160, W = 220, MAX_H = 200, EDGE = 12;
let timer = 0, shown = null, token = 0;
const card = () => document.getElementById("peek");
const wideEnough = () => matchMedia("(hover: hover) and (min-width: 901px)").matches;

function place(el, a, h) {
  const r = a.getBoundingClientRect();
  const top = Math.max(EDGE, Math.min(innerHeight - h - EDGE, r.top + r.height / 2 - h / 2));
  el.style.top = `${Math.round(top)}px`;
  el.style.height = `${Math.round(h)}px`;
}

function show(a) {
  const el = card(); if (!el) return;
  const slug = a.dataset.slug;
  if (shown === slug) return;
  const t = ++token, ar = Number(a.dataset.peekAr) || 1.5;
  const w = Math.min(W, MAX_H * ar), h = w / ar;
  const img = new Image();
  img.alt = ""; img.decoding = "async"; img.src = a.dataset.peek;
  img.decode().catch(() => {}).then(() => {
    if (t !== token) return;
    const was = shown;
    shown = slug;
    if (!was) el.style.transition = "none"; // popping up: straight to its place; only a move between names glides
    el.style.width = `${Math.round(w)}px`;
    place(el, a, h);
    if (!was) { void el.offsetWidth; el.style.transition = ""; }
    const old = [...el.children];
    el.append(img);
    if (!was) {
      // Popping up: from a little smaller and to the left, towards the name it belongs to.
      el.setAttribute("data-on", "");
      el.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateX(-6px) scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.32, .72, 0, 1)" });
    } else img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
    for (const o of old) setTimeout(() => o.remove(), 220);
  });
}
function hide() {
  clearTimeout(timer); token++;
  if (!shown) return;
  shown = null;
  const el = card(); if (!el) return;
  el.removeAttribute("data-on");
  setTimeout(() => { if (!shown) el.replaceChildren(); }, 260);
}

document.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "mouse" || !wideEnough()) return;
  const a = e.target.closest?.(".index .series-list a[data-peek]");
  if (!a) return;
  clearTimeout(timer);
  timer = setTimeout(() => show(a), shown ? 40 : REST); // already showing: the next one comes at once
});
document.addEventListener("pointerout", (e) => {
  if (e.pointerType !== "mouse" || !e.target.closest?.(".index .series-list")) return;
  if (e.relatedTarget?.closest?.(".index .series-list a")) return;
  clearTimeout(timer);
  timer = setTimeout(hide, 100);
});
// The list scrolls under a resting pointer: the picture goes rather than float beside the wrong name.
document.addEventListener("scroll", (e) => { if (shown && e.target.closest?.(".index-scroll")) hide(); }, true);
document.addEventListener("astro:before-preparation", hide);
