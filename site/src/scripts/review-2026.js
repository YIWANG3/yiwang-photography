// Sticky film-clock engine for /2026/ Selected Light.
// Inspired by AfterFrame's damped scroll-clock:
// - Maps scroll position to normalized film time U in [0, END]
// - Exponentially damps U toward scroll goal (tau 85ms desktop / 45ms touch) for silky inertia
// - Drives deterministic photography motion (curtain wipes, Ken Burns zoom, flipbook wipes, mosaic pullback)
// - Keeps typography decoupled via threshold-triggered CSS transitions so text is always sharp and readable

let cleanup = null;

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const norm = (v, a, b) => clamp((v - a) / Math.max(0.0001, b - a), 0, 1);
const smooth = (t) => t * t * (3 - 2 * t);
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const out3 = (t) => 1 - Math.pow(1 - clamp(t), 3);

function initReview() {
  cleanup?.();
  cleanup = null;

  const root = document.querySelector("[data-review-2026]");
  if (!root) return;

  const track = root.querySelector("[data-film-track]");
  const pin = root.querySelector("[data-film-pin]");
  const sceneEls = [...root.querySelectorAll("[data-film-scene]")];
  const indexBtns = [...root.querySelectorAll("[data-rev-idx]")];
  if (!track || !pin || !sceneEls.length) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const docEl = document.documentElement;

  // Bilingual sync matching site-wide <html data-lang>
  const syncLang = (lang) => {
    const zh = lang === "zh";
    docEl.dataset.lang = lang;
    docEl.lang = zh ? "zh-Hans" : "en";
    for (const el of document.querySelectorAll("[data-zh-aria-label], [data-zh-title], [data-zh-alt]")) {
      for (const [attr, key] of [["aria-label", "AriaLabel"], ["title", "Title"], ["alt", "Alt"]]) {
        if (!(`zh${key}` in el.dataset)) continue;
        if (!(`en${key}` in el.dataset)) el.dataset[`en${key}`] = el.getAttribute(attr) ?? "";
        el.setAttribute(attr, el.dataset[zh ? `zh${key}` : `en${key}`]);
      }
    }
    const title = document.querySelector("title");
    if (title) {
      if (!("en" in title.dataset)) title.dataset.en = title.textContent;
      document.title = zh && title.dataset.zh ? title.dataset.zh : title.dataset.en;
    }
  };

  let savedLang = null;
  try { savedLang = localStorage.getItem("lang"); } catch {}
  syncLang(savedLang === "zh" || savedLang === "en" ? savedLang : (/^zh\b/i.test(navigator.language || "") ? "zh" : "en"));

  // Build deterministic scene timeline table
  const XFADE = 0.16;
  let cursor = 0;
  const timeline = sceneEls.map((el, i) => {
    const weight = Number(el.dataset.weight || 1.2);
    const start = cursor;
    const end = cursor + weight;
    cursor = end;

    const kind = el.dataset.kind || "";
    const count = Number(el.dataset.count || 1);
    const restOffset =
      kind === "cover" ? 0 :
      kind === "dark-spread" ? weight * 0.66 :
      kind === "vertical" ? weight * 0.48 :
      kind === "paper" ? weight * 0.2 :
      weight * 0.92;

    return {
      idx: i,
      el,
      kind,
      count,
      surface: el.dataset.surface || "dark",
      chapter: el.dataset.chapter || "",
      start,
      end,
      weight,
      restU: i === sceneEls.length - 1 ? end : start + restOffset,
      // Cached DOM handles inside each scene
      coverMedia: el.querySelector('[data-anim="cover-media"] img'),
      coverTop: el.querySelector('[data-cap="cover-top"]'),
      coverBottom: el.querySelector('[data-cap="cover-bottom"]'),
      head: el.querySelector('[data-cap="head"]'),
      photoA: el.querySelector('[data-anim="photo-a"]'),
      photoAImg: el.querySelector('[data-anim="photo-a"] img'),
      photoB: el.querySelector('[data-anim="photo-b"]'),
      photoBImg: el.querySelector('[data-anim="photo-b"] img'),
      noteA: el.querySelector('[data-cap="note-a"]'),
      noteB: el.querySelector('[data-cap="note-b"]'),
      vertMedia: el.querySelector('[data-anim="vert-media"]'),
      vertImg: el.querySelector('[data-anim="vert-media"] img'),
      vertHead: el.querySelector('[data-cap="vert-head"]'),
      vertFoot: el.querySelector('[data-cap="vert-foot"]'),
      paperHead: el.querySelector('[data-cap="paper-head"]'),
      paperSlides: [...el.querySelectorAll("[data-paper-slide]")].map((s) => ({
        el: s,
        img: s.querySelector("img"),
      })),
      paperCaps: [...el.querySelectorAll("[data-paper-cap]")],
      mosaic: el.querySelector('[data-anim="mosaic"]'),
      epilogueBody: el.querySelector('[data-cap="epilogue-body"]'),
    };
  });

  const END = cursor;
  const maxScrollY = () => Math.max(1, track.offsetHeight - window.innerHeight);
  const scrollYForU = (u) => (clamp(u, 0, END) / END) * maxScrollY();
  const goalFromScroll = () => clamp(window.scrollY / maxScrollY(), 0, 1) * END;

  // Map chapter keys to their first scene's restU
  const chapterRestU = new Map();
  for (const s of timeline) {
    if (s.chapter && !chapterRestU.has(s.chapter)) {
      chapterRestU.set(s.chapter, s.restU);
    }
  }

  const onClick = (e) => {
    if (e.target.closest("[data-rev-lang]")) {
      const next = docEl.dataset.lang === "zh" ? "en" : "zh";
      try { localStorage.setItem("lang", next); } catch {}
      syncLang(next);
      return;
    }
    if (e.target.closest("[data-rev-top]")) {
      window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      return;
    }
    const idxBtn = e.target.closest("[data-rev-idx]");
    if (idxBtn) {
      const targetU = chapterRestU.get(idxBtn.dataset.revIdx);
      if (targetU != null) {
        window.scrollTo({ top: scrollYForU(targetU), behavior: reduced ? "auto" : "smooth" });
      }
    }
  };
  root.addEventListener("click", onClick);

  // Reduced motion: let CSS stack scenes statically, skip sticky scrubbing
  if (reduced) {
    cleanup = () => root.removeEventListener("click", onClick);
    return;
  }

  // Evaluate scene visuals purely from film-clock U
  let lastSurface = "";
  let lastChapter = "";
  let currentSceneIdx = 0;

  const setCap = (el, on) => {
    if (el) el.classList.toggle("is-on", !!on);
  };

  const renderScene = (s, U, isLast) => {
    const enterStart = s.idx === 0 ? -1 : s.start - XFADE;
    const enterEnd = s.start;
    const nextStart = isLast ? END + 10 : timeline[s.idx + 1].start;
    const exitStart = nextStart - XFADE;

    // Scene is visible from its crossfade-in start until the next scene is 100% opaque over it
    const visible = U >= enterStart - 0.001 && U <= nextStart + 0.001;
    if (!visible) {
      if (s.el.classList.contains("is-visible")) {
        s.el.classList.remove("is-visible", "is-active");
        s.el.style.opacity = "0";
      }
      return;
    }

    const op = s.idx === 0 ? 1 : smoother(norm(U, enterStart, enterEnd));
    const isActive = U >= enterStart + XFADE * 0.5 && U < exitStart + XFADE * 0.5;

    s.el.classList.add("is-visible");
    s.el.classList.toggle("is-active", isActive);
    s.el.style.opacity = op.toFixed(4);
    s.el.style.zIndex = String(s.idx + 1);

    if (isActive) {
      currentSceneIdx = s.idx;
      if (s.surface !== lastSurface) {
        lastSurface = s.surface;
        root.dataset.navSurface = s.surface;
      }
      if (s.chapter !== lastChapter) {
        lastChapter = s.chapter;
        for (const btn of indexBtns) {
          btn.setAttribute("aria-current", btn.dataset.revIdx === s.chapter ? "true" : "false");
        }
      }
    }

    const uLocal = clamp((U - s.start) / s.weight, 0, 1);

    if (s.kind === "cover") {
      if (s.coverMedia) {
        const z = 1.09 - 0.09 * smooth(norm(uLocal, 0, 0.92));
        s.coverMedia.style.transform = `scale(${z.toFixed(4)})`;
      }
      setCap(s.coverTop, uLocal < 0.92);
      setCap(s.coverBottom, uLocal < 0.92);
      return;
    }

    if (s.kind === "dark-spread") {
      setCap(s.head, U >= enterStart + XFADE * 0.4);

      // Photo A: downward curtain unroll + subtle zoom-settle
      const pA = out3(norm(uLocal, 0.0, 0.22));
      const zA = 1.09 - 0.09 * smooth(norm(uLocal, 0.0, 0.5));
      if (s.photoA) s.photoA.style.clipPath = `inset(0 0 ${((1 - pA) * 100).toFixed(2)}% 0)`;
      if (s.photoAImg) s.photoAImg.style.transform = `scale(${zA.toFixed(4)})`;
      setCap(s.noteA, uLocal >= 0.08);

      // Photo B: upward counterpoint curtain unroll + subtle zoom-settle
      const pB = out3(norm(uLocal, 0.18, 0.44));
      const zB = 1.09 - 0.09 * smooth(norm(uLocal, 0.18, 0.72));
      if (s.photoB) s.photoB.style.clipPath = `inset(${((1 - pB) * 100).toFixed(2)}% 0 0 0)`;
      if (s.photoBImg) s.photoBImg.style.transform = `scale(${zB.toFixed(4)})`;
      setCap(s.noteB, uLocal >= 0.26);
      return;
    }

    if (s.kind === "vertical") {
      const pOpen = out3(norm(U, enterStart + XFADE * 0.15, s.start + s.weight * 0.24));
      const margin = (1 - pOpen) * 4.5;
      if (s.vertMedia) {
        s.vertMedia.style.clipPath = `inset(${margin.toFixed(2)}% ${margin.toFixed(2)}% ${margin.toFixed(2)}% ${margin.toFixed(2)}%)`;
      }
      if (s.vertImg) {
        const zV = 1.1 - 0.09 * smooth(norm(uLocal, 0, 0.96));
        s.vertImg.style.transform = `scale(${zV.toFixed(4)})`;
      }
      setCap(s.vertHead, U >= enterStart + XFADE * 0.55);
      setCap(s.vertFoot, U >= enterStart + XFADE * 0.65);
      return;
    }

    if (s.kind === "paper") {
      setCap(s.paperHead, U >= enterStart + XFADE * 0.45);
      const n = s.paperSlides.length;
      const span = 0.88;
      const seg = span / n;
      let activeSlide = 0;

      for (let k = 0; k < n; k++) {
        const slide = s.paperSlides[k];
        const segStart = 0.04 + k * seg;
        const segEnd = segStart + seg;

        if (k === 0) {
          const p0 = out3(norm(uLocal, 0.0, 0.1));
          slide.el.style.clipPath = `inset(0 0 ${((1 - p0) * 100).toFixed(2)}% 0)`;
          slide.el.style.opacity = "1";
        } else {
          const pK = smoother(norm(uLocal, segStart - 0.05, segStart + 0.08));
          slide.el.style.clipPath = `inset(0 ${((1 - pK) * 100).toFixed(2)}% 0 0)`;
          slide.el.style.opacity = clamp(pK * 1.35, 0, 1).toFixed(4);
          if (uLocal >= segStart) activeSlide = k;
        }
        if (slide.img) {
          const zK = 1.06 - 0.06 * smooth(norm(uLocal, segStart, segEnd));
          slide.img.style.transform = `scale(${zK.toFixed(4)})`;
        }
      }

      for (let k = 0; k < n; k++) {
        s.paperSlides[k].el.classList.toggle("is-current", k === activeSlide);
        setCap(s.paperCaps[k], k === activeSlide && U >= enterStart + XFADE * 0.55);
      }
      return;
    }

    if (s.kind === "epilogue") {
      if (s.mosaic) {
        const zM = 1.2 - 0.18 * smooth(norm(uLocal, 0, 0.72));
        s.mosaic.style.transform = `scale(${zM.toFixed(4)})`;
      }
      setCap(s.epilogueBody, U >= enterStart + XFADE * 0.65);
    }
  };

  // Exponentially damped scroll clock (AfterFrame style)
  const isTouch = matchMedia("(pointer: coarse)").matches;
  const TAU = isTouch ? 45 : 85;
  let U = goalFromScroll();
  let goal = U;
  let rafId = 0;
  let lastT = 0;
  let settleTimer = 0;

  const paintAll = () => {
    for (let i = 0; i < timeline.length; i++) {
      renderScene(timeline[i], U, i === timeline.length - 1);
    }
  };

  const markMoving = () => {
    pin.classList.add("is-moving");
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => pin.classList.remove("is-moving"), 520);
  };

  const tick = (now) => {
    rafId = 0;
    const dt = lastT ? Math.min(64, now - lastT) : 16;
    lastT = now;

    const diff = goal - U;
    if (Math.abs(diff) > 2.4) {
      // Fast scrollbar jump: leap closer so damping finishes snappily
      U = goal - Math.sign(diff) * 0.35;
    } else if (Math.abs(diff) < 0.0006) {
      U = goal;
    } else {
      U += diff * (1 - Math.exp(-dt / TAU));
    }

    paintAll();

    if (Math.abs(goal - U) >= 0.0006) {
      rafId = requestAnimationFrame(tick);
    } else {
      lastT = 0;
    }
  };

  const onScroll = () => {
    goal = goalFromScroll();
    markMoving();
    if (!rafId) rafId = requestAnimationFrame(tick);
  };

  const onKeyDown = (e) => {
    if (document.body.hasAttribute("data-lb-open")) return;
    if (e.key === "ArrowDown" || e.key === "PageDown") {
      const next = Math.min(timeline.length - 1, currentSceneIdx + 1);
      if (next !== currentSceneIdx) {
        e.preventDefault();
        window.scrollTo({ top: scrollYForU(timeline[next].restU), behavior: "smooth" });
      }
    } else if (e.key === "ArrowUp" || e.key === "PageUp") {
      const prev = Math.max(0, currentSceneIdx - 1);
      if (prev !== currentSceneIdx) {
        e.preventDefault();
        window.scrollTo({ top: scrollYForU(timeline[prev].restU), behavior: "smooth" });
      }
    }
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  window.addEventListener("keydown", onKeyDown);

  // Initial synchronous paint
  paintAll();

  cleanup = () => {
    if (rafId) cancelAnimationFrame(rafId);
    clearTimeout(settleTimer);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onScroll);
    window.removeEventListener("keydown", onKeyDown);
    root.removeEventListener("click", onClick);
  };
}

document.addEventListener("astro:page-load", initReview);
document.addEventListener("astro:before-swap", () => {
  cleanup?.();
  cleanup = null;
});
initReview();
