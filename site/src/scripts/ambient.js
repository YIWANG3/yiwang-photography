// Ambient light: on a series page the page takes on, faintly, the colour of the photograph in the middle of the
// screen, and changes slowly as the next one is scrolled to (the colour is measured at render: item.tint). On the
// home page the cover under the pointer gives it. The stylesheet draws it (--amb, behind everything); elsewhere it
// fades back to the plain page.
const root = document.documentElement;
let watcher = null, own = null;

function paint() {
  if (own) root.style.setProperty("--amb", own);
  else root.style.removeProperty("--amb");
}

function watch() {
  watcher?.disconnect(); watcher = null; own = null;
  const imgs = [...document.querySelectorAll("main .flow img[data-tint]")];
  if (imgs.length) {
    own = imgs[0].dataset.tint;
    // A thin band across the middle of the window: whichever photograph crosses it gives the light.
    watcher = new IntersectionObserver((entries) => {
      const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (hit) { own = hit.target.dataset.tint; paint(); }
    }, { rootMargin: "-45% 0px -45% 0px" });
    for (const img of imgs) watcher.observe(img);
  }
  paint();
}

// Home: the cover under the pointer.
document.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "mouse") return;
  const img = e.target.closest?.("main .cover")?.querySelector("img[data-tint]");
  if (img) { own = img.dataset.tint; paint(); }
});
document.addEventListener("pointerout", (e) => {
  if (e.pointerType !== "mouse" || !e.target.closest?.("main .covers")) return;
  if (!e.relatedTarget?.closest?.("main .cover")) { own = null; paint(); }
});

document.addEventListener("astro:page-load", watch);
