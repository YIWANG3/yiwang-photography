// Six distinct 9:16 (1080×1920) HTML/CSS motion-graphics templates for deterministic frame-by-frame
// rendering via Chrome Headless CDP → ffmpeg. Every template keeps core typography and grids strictly
// inside the social platform safe area: left:72, right:150 (width:858), top:220, bottom:420 (height:1280).

export const STYLES = ["wrapped", "contact-sheet", "color-spectrum", "beat-cut", "editorial", "journey-map"];

const BASE_HELPERS = `
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const norm = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
const easeInOut = (x) => { x = clamp(x); return x < 0.5 ? 4*x*x*x : 1 - Math.pow(-2*x + 2, 3) / 2; };
const easeBack = (x) => { x = clamp(x); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const pick = (i) => P[((i % P.length) + P.length) % P.length];
function waitImages() {
  Promise.all([...document.images].map(img => img.complete ? Promise.resolve() : new Promise(r => { img.onload = img.onerror = r; })))
    .then(() => { window.__ready = true; });
}
`;

const SAFE_GUIDE_CSS = `
  #safe-guide {
    display: none; position: absolute; left: 72px; top: 220px; width: 858px; height: 1280px;
    border: 2px dashed rgba(255, 214, 90, 0.7); z-index: 99; pointer-events: none;
  }
  #safe-guide::after {
    content: "SAFE AREA 858×1280"; position: absolute; left: 12px; bottom: 12px;
    font-family: Helvetica Neue, sans-serif; font-size: 18px; color: rgba(255, 214, 90, 0.85);
  }
`;

export function buildTemplateHtml(style, data) {
  const safeJson = JSON.stringify(data).replace(/</g, "\\u003c");
  if (style === "contact-sheet") return buildContactSheet(safeJson);
  if (style === "color-spectrum") return buildColorSpectrum(safeJson);
  if (style === "beat-cut") return buildBeatCut(safeJson);
  if (style === "editorial") return buildEditorial(safeJson);
  if (style === "journey-map") return buildJourneyMap(safeJson);
  return buildWrapped(safeJson);
}

// ============================================================================
// 1. CONTACT SHEET (暗房接触印样 · 32s)
// Full 5×5 35mm contact sheet with sprocket holes, animated red grease-pencil
// circles, and physical camera zoom-in / zoom-out dives into 5 hero frames.
// ============================================================================
function buildContactSheet(safeJson) {
  return `<!doctype html>
<html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; overflow: hidden; background: #0b0b0c; color: #eceae4;
    font-family: "Iowan Old Style", "Songti SC", "PingFang SC", Georgia, serif; -webkit-font-smoothing: antialiased; }
  #stage { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: #0b0b0c; }
  ${SAFE_GUIDE_CSS}
  #top-bar { display: none; }
  #viewport { position: absolute; left: 72px; top: 230px; width: 858px; height: 1230px; overflow: hidden; border-radius: 4px;
    background: #111113; }
  #sheet { position: absolute; left: 0; top: 70px; width: 858px; padding: 18px 26px; transform-origin: 0 0; will-change: transform; }
  .film-row { position: relative; display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; padding: 26px 0;
    border-top: 1px dashed rgba(242, 184, 96, 0.22); }
  .film-row:last-child { border-bottom: 1px dashed rgba(242, 184, 96, 0.22); }
  .sprockets { position: absolute; left: 0; right: 0; top: 5px; height: 12px; display: flex; justify-content: space-between; padding: 0 8px; opacity: 0.22; }
  .sprockets span { width: 16px; height: 10px; border-radius: 2px; background: #f2b860; }
  .cell { position: relative; aspect-ratio: 4/3; background: #1a1a1d; overflow: hidden; border-radius: 2px; }
  .cell img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .code { position: absolute; left: 4px; bottom: 2px; font-family: "Courier New", monospace; font-size: 13px;
    color: rgba(242, 184, 96, 0.9); text-shadow: 0 1px 4px #000; }
  #pencil-svg { position: absolute; inset: 0; width: 858px; height: 1100px; pointer-events: none; overflow: visible; }
  .ring { fill: none; stroke: #e83b2e; stroke-width: 5.5; stroke-linecap: round; stroke-dasharray: 520; stroke-dashoffset: 520;
    filter: drop-shadow(0 0 8px rgba(232,59,46,0.55)); }
  #detail-overlay { position: absolute; left: 72px; top: 1210px; width: 858px; padding: 26px 28px; z-index: 45;
    background: rgba(11, 11, 12, 0.84); border: 1px solid rgba(255,255,255,0.14); border-radius: 10px;
    backdrop-filter: blur(14px); opacity: 0; }
  #d-code { font-family: "Courier New", monospace; font-size: 20px; color: #f2b860; letter-spacing: 0.14em; }
  #d-place { font-size: 40px; color: #fff; margin-top: 6px; }
  #d-cap { font-size: 26px; color: rgba(236,234,228,0.84); margin-top: 8px; line-height: 1.45; }
  #d-exif { font-family: "Helvetica Neue", sans-serif; font-size: 19px; color: rgba(236,234,228,0.52); margin-top: 10px; }
  #stamp { position: absolute; left: 72px; top: 1265px; width: 858px; padding: 28px 34px; z-index: 50;
    border: 2px solid rgba(232, 59, 46, 0.78); background: rgba(11,11,12,0.88); border-radius: 8px;
    display: flex; justify-content: space-between; align-items: center; opacity: 0; }
  #stamp h2 { font-size: 44px; color: #fff; font-weight: 400; }
  #stamp p { font-family: "Courier New", monospace; font-size: 20px; color: #e83b2e; letter-spacing: 0.16em; margin-top: 6px; }
  #stamp-right { text-align: right; font-family: "Courier New", monospace; font-size: 20px; color: rgba(236,234,228,0.72); }
</style></head>
<body><div id="stage">
  <div id="top-bar"><span id="tb-l"></span><span id="tb-r">KODAK 400 · 35MM</span></div>
  <div id="viewport"><div id="sheet"></div></div>
  <div id="detail-overlay"><div id="d-code"></div><div id="d-place"></div><div id="d-cap"></div><div id="d-exif"></div></div>
  <div id="stamp"><div><h2 id="st-title"></h2><p id="st-sub"></p></div><div id="stamp-right"><div>yiwang.photography</div><div>AfterFrame</div></div></div>
  <div id="safe-guide"></div>
</div>
<script>
const D = ${safeJson}; const zh = D.lang === "zh"; const P = D.photos;
${BASE_HELPERS}
if (D.safeGuide) document.getElementById("safe-guide").style.display = "block";
document.getElementById("tb-l").textContent = D.year + (zh ? " · 暗房接触印样" : " · CONTACT SHEET");
document.getElementById("st-title").textContent = zh ? D.year + " 年度选片" : D.year + " SELECTED";
document.getElementById("st-sub").textContent = zh ? "去一些地方，拍一些照。" : "GO PLACES. TAKE PHOTOGRAPHS.";

// Build 5×5 contact sheet
const sheet = document.getElementById("sheet");
const cellRects = [];
const picks = [1, 7, 13, 19, 20]; // 5 highlight indices across the 25-frame sheet
for (let r = 0; r < 5; r++) {
  const row = document.createElement("div"); row.className = "film-row";
  const sp = document.createElement("div"); sp.className = "sprockets";
  for (let s = 0; s < 18; s++) sp.appendChild(document.createElement("span"));
  row.appendChild(sp);
  for (let c = 0; c < 5; c++) {
    const idx = r * 5 + c;
    const ph = pick(idx);
    const cell = document.createElement("div"); cell.className = "cell";
    cell.innerHTML = '<img src="' + ph.url + '" /><span class="code">' + String(idx + 1).padStart(2, "0") + 'A</span>';
    row.appendChild(cell);
  }
  sheet.appendChild(row);
}
const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
svg.setAttribute("id", "pencil-svg");
sheet.appendChild(svg);

// Measure each cell's position inside #sheet once layout settles
const cells = [...sheet.querySelectorAll(".cell")];
const rings = [];
const sRect = sheet.getBoundingClientRect();
cells.forEach((cell, idx) => {
  const r = cell.getBoundingClientRect();
  cellRects.push({ x: r.left - sRect.left, y: r.top - sRect.top, w: r.width, h: r.height });
});
picks.forEach((idx) => {
  const rc = cellRects[idx];
  const el = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
  el.setAttribute("class", "ring");
  el.setAttribute("cx", String(rc.x + rc.w / 2));
  el.setAttribute("cy", String(rc.y + rc.h / 2));
  el.setAttribute("rx", String(rc.w * 0.56));
  el.setAttribute("ry", String(rc.h * 0.62));
  svg.appendChild(el);
  rings.push({ idx, el });
});

waitImages();
window.__TOTAL_DURATION = 32.0;

const detail = document.getElementById("detail-overlay");
const dCode = document.getElementById("d-code");
const dPlace = document.getElementById("d-place");
const dCap = document.getElementById("d-cap");
const dExif = document.getElementById("d-exif");
const stamp = document.getElementById("stamp");

window.__seek = function(t) {
  // Initial exposure reveal (0..2.8s)
  const exp = easeOut(norm(t, 0, 2.2));
  sheet.style.filter = "brightness(" + (0.25 + exp * 0.75).toFixed(3) + ")";
  detail.style.opacity = "0";
  stamp.style.opacity = "0";

  let scale = 1, tx = 0, ty = 0;

  // 5 dives: each 4.6s long starting at 3.2s → 3.2 .. 26.2s
  const startT = 3.2, slot = 4.6;
  rings.forEach((rg, k) => {
    const t0 = startT + k * slot;
    const drawP = easeOut(norm(t, t0, t0 + 0.65));
    rg.el.style.strokeDashoffset = String(520 * (1 - drawP));

    if (t >= t0 && t < t0 + slot) {
      const zIn = easeInOut(norm(t, t0 + 0.55, t0 + 1.45));
      const zOut = easeInOut(norm(t, t0 + 3.65, t0 + 4.45));
      const z = zIn * (1 - zOut);
      const rc = cellRects[rg.idx];
      const targetScale = 5.1;
      scale = 1 + (targetScale - 1) * z;
      // Center zoomed cell at x=429, y=420 inside #viewport (sheet starts at top:70)
      const cx = rc.x + rc.w / 2, cy = rc.y + rc.h / 2;
      tx = (429 - cx * scale) * z;
      ty = (350 - cy * scale) * z;

      const capOp = easeOut(norm(t, t0 + 1.15, t0 + 1.65)) * (1 - easeOut(norm(t, t0 + 3.45, t0 + 3.9)));
      detail.style.opacity = String(capOp);
      detail.style.transform = "translateY(" + ((1 - capOp) * 24).toFixed(1) + "px)";
      const ph = pick(rg.idx);
      dCode.textContent = "FRAME " + String(rg.idx + 1).padStart(2, "0") + "A · " + (ph.chapter || D.year);
      dPlace.textContent = ph.place || (zh ? "精选瞬间" : "Selected Frame");
      dCap.textContent = ph.caption || "";
      dExif.textContent = ph.exif || "";
    }
  });

  // Finale stamp (26.6 .. 32.0s)
  if (t >= 26.6) {
    const sp = easeOut(norm(t, 26.8, 27.6));
    stamp.style.opacity = String(sp);
    stamp.style.transform = "scale(" + (1.08 - sp * 0.08).toFixed(4) + ")";
    scale = 1 - norm(t, 26.6, 32.0) * 0.03;
  }

  sheet.style.transform = "translate(" + tx.toFixed(1) + "px," + ty.toFixed(1) + "px) scale(" + scale.toFixed(4) + ")";
};
</script></body></html>`;
}

// ============================================================================
// 2. COLOR SPECTRUM (色彩光谱 · 28s)
// Sorts all photos by real extracted Hue, transitions via chromatic wipes,
// renders 3-photo matching-hue triptychs, and finishes with a 25-chip Palette Card.
// ============================================================================
function buildColorSpectrum(safeJson) {
  return `<!doctype html>
<html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; overflow: hidden; background: #09090c; color: #f4f2ed;
    font-family: "Iowan Old Style", "Songti SC", "PingFang SC", Georgia, serif; -webkit-font-smoothing: antialiased; }
  #stage { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: #09090c; }
  ${SAFE_GUIDE_CSS}
  #wash { position: absolute; inset: -10%; filter: blur(60px); opacity: 0.42; transition: none; }
  #hdr { display: none; }
  #hdr-l { font-family: "Helvetica Neue", "PingFang SC", sans-serif; font-size: 20px; letter-spacing: 0.2em; color: rgba(255,255,255,0.68); }
  #hdr-hex { font-family: "Courier New", monospace; font-size: 22px; color: #fff; padding: 4px 12px; border-radius: 6px;
    border: 1px solid rgba(255,255,255,0.22); }
  .layer { position: absolute; inset: 0; opacity: 0; z-index: 20; }
  #intro { position: absolute; left: 72px; top: 380px; width: 858px; }
  #intro-swatches { display: flex; gap: 6px; height: 220px; margin-bottom: 48px; }
  #intro-swatches div { flex: 1; border-radius: 6px; }
  .big-t { font-size: 76px; line-height: 1.1; color: #fff; }
  .big-s { font-size: 30px; color: rgba(244,242,237,0.78); margin-top: 18px; line-height: 1.5; }
  .band-box { position: absolute; left: 72px; top: 245px; width: 858px; }
  .band-name { font-size: 56px; color: #fff; }
  .band-sub { font-family: "Helvetica Neue", "PingFang SC", sans-serif; font-size: 21px; letter-spacing: 0.16em; color: rgba(255,255,255,0.62); margin-top: 6px; }
  .triptych { margin-top: 28px; display: grid; gap: 16px; }
  .tri-main { width: 100%; height: 520px; border-radius: 10px; overflow: hidden; border: 1px solid rgba(255,255,255,0.16);
    box-shadow: 0 28px 72px rgba(0,0,0,0.55); }
  .tri-main img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .tri-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; height: 280px; }
  .tri-pair div { border-radius: 8px; overflow: hidden; border: 1px solid rgba(255,255,255,0.14); }
  .tri-pair img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .tri-cap { font-size: 28px; color: rgba(255,255,255,0.88); margin-top: 18px; }
  #palette-bar { position: absolute; left: 72px; top: 1410px; width: 858px; height: 42px; z-index: 40;
    display: flex; gap: 4px; padding: 6px; border-radius: 10px; background: rgba(12,12,16,0.78); border: 1px solid rgba(255,255,255,0.14); }
  #palette-bar div { flex: 1; border-radius: 4px; opacity: 0.35; }
  #card-final { position: absolute; left: 72px; top: 330px; width: 858px; padding: 36px; border-radius: 16px;
    background: #f5f3ee; color: #161614; box-shadow: 0 36px 90px rgba(0,0,0,0.65); }
  #chip-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }
  .chip { aspect-ratio: 1; border-radius: 8px; }
  #card-meta { margin-top: 32px; display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px solid rgba(22,22,20,0.16); padding-top: 22px; }
  #card-meta h2 { font-size: 48px; font-weight: 400; line-height: 1.1; }
  #card-meta p { font-family: "Helvetica Neue", "PingFang SC", sans-serif; font-size: 20px; color: #5e5d58; margin-top: 6px; }
</style></head>
<body><div id="stage">
  <div id="wash"></div>
  <div id="hdr"><span id="hdr-l"></span><span id="hdr-hex">#C96A3B</span></div>
  <div class="layer" id="l-intro"><div id="intro"><div id="intro-swatches"></div><div class="big-t" id="i-t"></div><div class="big-s" id="i-s"></div></div></div>
  <div class="layer" id="l-b0"></div>
  <div class="layer" id="l-b1"></div>
  <div class="layer" id="l-b2"></div>
  <div class="layer" id="l-b3"></div>
  <div class="layer" id="l-end">
    <div id="card-final"><div id="chip-grid"></div><div id="card-meta"><div><h2 id="cm-t"></h2><p id="cm-s"></p></div><p>yiwang.photography</p></div></div>
  </div>
  <div id="palette-bar"></div>
  <div id="safe-guide"></div>
</div>
<script>
const D = ${safeJson}; const zh = D.lang === "zh"; const P = D.photos;
${BASE_HELPERS}
if (D.safeGuide) document.getElementById("safe-guide").style.display = "block";
document.getElementById("hdr-l").textContent = D.year + (zh ? " · 色彩光谱" : " · COLOR SPECTRUM");
document.getElementById("i-t").textContent = zh ? D.year + " · 色彩光谱" : D.year + " · Color Spectrum";
document.getElementById("i-s").textContent = zh ? "按主色调重排全年 25 张精选，从冷蓝调一路走到晚霞与霓虹。" : "25 photographs reordered by dominant hue — from cobalt dusk to ember gold.";
document.getElementById("cm-t").textContent = D.year + (zh ? " 年度色票" : " Annual Palette");
document.getElementById("cm-s").textContent = zh ? "25 个瞬间提取的真实色彩 · AfterFrame" : "25 extracted tones · AfterFrame";

// Compute HSL hue from hex tint and sort photos into a chromatic journey (cool -> warm -> crimson)
function hexHue(hex) {
  const m = (hex || "#888888").replace("#", "");
  const r = parseInt(m.slice(0,2),16)/255, g = parseInt(m.slice(2,4),16)/255, b = parseInt(m.slice(4,6),16)/255;
  const max = Math.max(r,g,b), min = Math.min(r,g,b), d = max - min;
  if (!d) return 220;
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
// Shift hue so cool blues (210) come first, then greens/teals, then gold/amber (35), then red/magenta (0/340)
const sorted = [...P].sort((a, b) => ((hexHue(b.tint) + 120) % 360) - ((hexHue(a.tint) + 120) % 360));

const introSw = document.getElementById("intro-swatches");
const palBar = document.getElementById("palette-bar");
const chipGrid = document.getElementById("chip-grid");
const barChips = [], introChips = [], finalChips = [];
for (let i = 0; i < 25; i++) {
  const c = sorted[i % sorted.length].tint || "#888";
  const d1 = document.createElement("div"); d1.style.background = c; introSw.appendChild(d1); introChips.push(d1);
  const d2 = document.createElement("div"); d2.style.background = c; palBar.appendChild(d2); barChips.push(d2);
  const d3 = document.createElement("div"); d3.className = "chip"; d3.style.background = c; chipGrid.appendChild(d3); finalChips.push(d3);
}

const bands = [
  { name: zh ? "蓝调与海雾" : "Cobalt & Sea Mist", sub: "01 / 04 · COOL SPECTRUM", items: sorted.slice(0, 6) },
  { name: zh ? "晴空与山野" : "Clear Sky & Ridge", sub: "02 / 04 · DAYLIGHT TONES", items: sorted.slice(6, 12) },
  { name: zh ? "琥珀与余晖" : "Amber & Golden Hour", sub: "03 / 04 · WARM LIGHT", items: sorted.slice(12, 18) },
  { name: zh ? "晚霞与霓虹" : "Ember & Neon", sub: "04 / 04 · DEEP CRIMSON", items: sorted.slice(18, 25) },
];
const bandEls = bands.map((b, idx) => {
  const el = document.getElementById("l-b" + idx);
  const a = b.items[0] || sorted[0], b2 = b.items[2] || sorted[1], b3 = b.items[4] || sorted[2];
  el.innerHTML = '<div class="band-box"><div class="band-name">' + b.name + '</div><div class="band-sub">' + b.sub + '</div>'
    + '<div class="triptych"><div class="tri-main"><img src="' + a.url + '" /></div>'
    + '<div class="tri-pair"><div><img src="' + b2.url + '" /></div><div><img src="' + b3.url + '" /></div></div></div>'
    + '<div class="tri-cap">' + (a.place || "") + (a.caption ? " · " + a.caption : "") + '</div></div>';
  return { el, hex: a.tint || "#c96a3b" };
});

waitImages();
window.__TOTAL_DURATION = 28.0;
const wash = document.getElementById("wash");
const hdrHex = document.getElementById("hdr-hex");
const lIntro = document.getElementById("l-intro");
const lEnd = document.getElementById("l-end");

window.__seek = function(t) {
  lIntro.style.opacity = "0"; lEnd.style.opacity = "0";
  bandEls.forEach(b => { b.el.style.opacity = "0"; b.el.style.clipPath = "none"; });

  // Illuminate bottom palette bar progressively
  const activeIdx = Math.min(24, Math.floor(norm(t, 2.5, 24.0) * 25));
  barChips.forEach((c, i) => { c.style.opacity = i <= activeIdx ? "1" : "0.22"; c.style.transform = i === activeIdx ? "scaleY(1.25)" : "none"; });

  // Intro 0..3.6s
  if (t < 3.8) {
    const out = easeInOut(norm(t, 3.0, 3.65));
    lIntro.style.opacity = String(1 - out);
    lIntro.style.transform = "translateY(" + (-out * 60).toFixed(1) + "px)";
    introChips.forEach((c, i) => {
      const p = easeOut(norm(t, i * 0.04, 0.55 + i * 0.04));
      c.style.transform = "scaleY(" + p.toFixed(3) + ")";
      c.style.transformOrigin = "bottom";
    });
    wash.style.background = "radial-gradient(circle at 50% 45%, " + (sorted[0].tint || "#3a6ea5") + ", transparent 72%)";
    hdrHex.textContent = (sorted[0].tint || "#3A6EA5").toUpperCase();
  }

  // 4 Chromatic Chapters: 3.3 .. 23.3s (5s each)
  bandEls.forEach((b, idx) => {
    const t0 = 3.3 + idx * 5.0, t1 = t0 + 5.0;
    if (t >= t0 - 0.1 && t < t1 + 0.5) {
      const wipeIn = easeInOut(norm(t, t0, t0 + 0.7));
      const out = easeInOut(norm(t, t1 - 0.5, t1 + 0.1));
      b.el.style.opacity = String(1 - out);
      b.el.style.clipPath = "inset(0 " + ((1 - wipeIn) * 100).toFixed(2) + "% 0 0)";
      const mainImg = b.el.querySelector(".tri-main img");
      if (mainImg) mainImg.style.transform = "scale(" + (1.08 - norm(t, t0, t1) * 0.08).toFixed(4) + ")";
      if (t >= t0 + 0.2 && t < t1) {
        wash.style.background = "radial-gradient(circle at 50% 42%, " + b.hex + ", transparent 70%)";
        hdrHex.textContent = b.hex.toUpperCase();
      }
    }
  });

  // Palette Card Finale: 23.0 .. 28.0s
  if (t >= 23.0) {
    const p = easeOut(norm(t, 23.2, 24.1));
    lEnd.style.opacity = String(p);
    lEnd.style.transform = "translateY(" + ((1 - p) * 54).toFixed(1) + "px) scale(" + (0.94 + p * 0.06).toFixed(4) + ")";
    finalChips.forEach((c, i) => {
      const cp = easeOut(norm(t, 23.4 + i * 0.04, 24.0 + i * 0.04));
      c.style.opacity = String(cp);
      c.style.transform = "scale(" + (0.7 + cp * 0.3).toFixed(3) + ")";
    });
  }
};
</script></body></html>`;
}

// ============================================================================
// 3. BEAT CUT (节拍卡点 · 22s)
// High-energy Douyin/Reels cut: 14-frame rapid burst -> 3 giant-typography
// city/theme blocks with punch cuts + slow breath -> 2×2 quad climax -> stark end.
// ============================================================================
function buildBeatCut(safeJson) {
  return `<!doctype html>
<html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; overflow: hidden; background: #050507; color: #fff;
    font-family: "Helvetica Neue", "PingFang SC", sans-serif; -webkit-font-smoothing: antialiased; }
  #stage { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: #050507; }
  ${SAFE_GUIDE_CSS}
  .layer { position: absolute; inset: 0; opacity: 0; }
  #burst-frame { position: absolute; left: 72px; top: 320px; width: 858px; height: 1060px; overflow: hidden; border-radius: 8px; }
  #burst-frame img { width: 100%; height: 100%; object-fit: cover; }
  #burst-num { position: absolute; left: 72px; top: 235px; font-size: 38px; font-weight: 700; letter-spacing: 0.14em; }
  .giant-bg { position: absolute; left: -40px; top: 430px; font-size: 210px; font-weight: 800; letter-spacing: -0.04em;
    color: rgba(255,255,255,0.09); white-space: nowrap; user-select: none; }
  .beat-tag { display: none; }
  .beat-title { position: absolute; left: 72px; top: 250px; font-size: 72px; font-weight: 700; letter-spacing: -0.02em; }
  .beat-pic { position: absolute; left: 72px; top: 365px; width: 858px; height: 890px; border-radius: 8px; overflow: hidden;
    box-shadow: 0 32px 84px rgba(0,0,0,0.7); }
  .beat-pic img { width: 100%; height: 100%; object-fit: cover; }
  .beat-cap { position: absolute; left: 72px; top: 1300px; width: 858px; font-family: "Songti SC", Georgia, serif;
    font-size: 34px; color: rgba(255,255,255,0.9); }
  #quad { position: absolute; left: 72px; top: 330px; width: 858px; height: 1040px; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 14px; }
  #quad div { overflow: hidden; border-radius: 8px; }
  #quad img { width: 100%; height: 100%; object-fit: cover; }
  #end-box { position: absolute; left: 72px; top: 680px; width: 858px; }
  #end-year { font-size: 220px; font-weight: 800; line-height: 0.9; letter-spacing: -0.05em; }
  #end-sub { font-family: "Songti SC", Georgia, serif; font-size: 38px; color: rgba(255,255,255,0.78); margin-top: 24px; }
  #end-url { font-size: 22px; letter-spacing: 0.2em; color: rgba(255,255,255,0.48); margin-top: 20px; }
</style></head>
<body><div id="stage">
  <div class="layer" id="l-burst"><div id="burst-num">01 / 25</div><div id="burst-frame"><img id="burst-img" src="" /></div></div>
  <div class="layer" id="l-city">
    <div class="giant-bg" id="c-bg"></div>
    <div class="beat-tag" id="c-tag"></div>
    <div class="beat-title" id="c-title"></div>
    <div class="beat-pic"><img id="c-img" src="" /></div>
    <div class="beat-cap" id="c-cap"></div>
  </div>
  <div class="layer" id="l-quad"><div id="quad"><div><img id="q0"/></div><div><img id="q1"/></div><div><img id="q2"/></div><div><img id="q3"/></div></div></div>
  <div class="layer" id="l-end"><div id="end-box"><div id="end-year"></div><div id="end-sub"></div><div id="end-url">YIWANG.PHOTOGRAPHY</div></div></div>
  <div id="safe-guide"></div>
</div>
<script>
const D = ${safeJson}; const zh = D.lang === "zh"; const P = D.photos;
${BASE_HELPERS}
if (D.safeGuide) document.getElementById("safe-guide").style.display = "block";
document.getElementById("end-year").textContent = D.year;
document.getElementById("end-sub").textContent = zh ? "去一些地方，拍一些照。" : "Go places. Take photographs.";

const blocks = [
  { tag: "CHAPTER 01", bg: "CALIFORNIA", title: zh ? "旧金山与海岸" : "CALIFORNIA COAST", idx: [0,1,2,3,5,7] },
  { tag: "CHAPTER 02", bg: "NEW YORK", title: zh ? "纽约三季" : "NEW YORK CITY", idx: [9,10,11,12,13,14] },
  { tag: "CHAPTER 03", bg: "GOLDEN HOUR", title: zh ? "山雾与余晖" : "MIST & GOLD", idx: [18,19,20,21,22,23] },
];

waitImages();
window.__TOTAL_DURATION = 22.0;
const lBurst = document.getElementById("l-burst"), lCity = document.getElementById("l-city"), lQuad = document.getElementById("l-quad"), lEnd = document.getElementById("l-end");
const burstImg = document.getElementById("burst-img"), burstNum = document.getElementById("burst-num");
const cBg = document.getElementById("c-bg"), cTag = document.getElementById("c-tag"), cTitle = document.getElementById("c-title"), cImg = document.getElementById("c-img"), cCap = document.getElementById("c-cap");
const qImgs = [0,1,2,3].map(i => document.getElementById("q"+i));

window.__seek = function(t) {
  lBurst.style.opacity = lCity.style.opacity = lQuad.style.opacity = lEnd.style.opacity = "0";
  lCity.style.transform = "none";

  // 0..2.8s: 14-frame rapid burst
  if (t < 2.8) {
    lBurst.style.opacity = "1";
    const i = Math.min(13, Math.floor(t / 0.2));
    const lp = (t % 0.2) / 0.2;
    burstImg.src = pick(i * 2).url;
    burstImg.style.transform = "scale(" + (1.14 - easeOut(lp) * 0.14).toFixed(4) + ")";
    burstNum.textContent = String(i + 1).padStart(2, "0") + " / " + String(P.length).padStart(2, "0") + " · " + D.year;
    return;
  }

  // 2.8..15.4s: 3 city blocks (4.2s each: 5 fast 0.48s cuts + 1.8s slow breath + whip pan out)
  if (t < 15.4) {
    lCity.style.opacity = "1";
    const bi = Math.min(2, Math.floor((t - 2.8) / 4.2));
    const bt = (t - 2.8) - bi * 4.2;
    const b = blocks[bi];
    cBg.textContent = b.bg + "  " + b.bg;
    cBg.style.transform = "translateX(" + (-bt * 90).toFixed(1) + "px)";
    cTag.textContent = b.tag + " · " + D.year;
    cTitle.textContent = b.title;

    let pi, scale;
    if (bt < 2.4) {
      const step = Math.min(4, Math.floor(bt / 0.48));
      const sp = (bt % 0.48) / 0.48;
      pi = b.idx[step];
      scale = 1.12 - easeOut(sp) * 0.12;
    } else {
      pi = b.idx[5];
      scale = 1.0 + norm(bt, 2.4, 4.2) * 0.08;
    }
    const ph = pick(pi);
    cImg.src = ph.url;
    cImg.style.transform = "scale(" + scale.toFixed(4) + ")";
    cCap.textContent = ph.place || "";

    const whipIn = 1 - easeOut(norm(bt, 0, 0.25));
    const whipOut = easeInOut(norm(bt, 3.92, 4.2));
    lCity.style.transform = "translateX(" + (whipIn * 360 - whipOut * 1080).toFixed(1) + "px)";
    return;
  }

  // 15.4..19.0s: 2×2 Quad rapid montage climax
  if (t < 19.0) {
    lQuad.style.opacity = "1";
    const step = Math.floor((t - 15.4) / 0.3);
    qImgs.forEach((im, k) => {
      im.src = pick(step * 4 + k).url;
      const lp = ((t - 15.4) % 0.3) / 0.3;
      im.style.transform = "scale(" + (1.08 - easeOut(lp) * 0.08).toFixed(4) + ")";
    });
    return;
  }

  // 19.0..22.0s: Stark finale
  const ep = easeOut(norm(t, 19.0, 19.6));
  lEnd.style.opacity = String(ep);
  lEnd.style.transform = "translateY(" + ((1 - ep) * 40).toFixed(1) + "px)";
};
</script></body></html>`;
}

// ============================================================================
// 4. MAGAZINE EDITORIAL (暖白杂志折页 · 34s)
// Warm archival paper (#f4f1ea), Kinfolk/Cereal minimalism, stacked paper
// page-slide transitions, asymmetric spreads, and Swiss-style index colophon.
// ============================================================================
function buildEditorial(safeJson) {
  return `<!doctype html>
<html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; overflow: hidden; background: #f4f1ea; color: #191917;
    font-family: "Iowan Old Style", "Songti SC", "PingFang SC", Georgia, serif; -webkit-font-smoothing: antialiased; }
  #stage { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: #f4f1ea; }
  ${SAFE_GUIDE_CSS}
  .page { position: absolute; inset: 0; background: #f4f1ea; box-shadow: 0 -24px 60px rgba(0,0,0,0.14); will-change: transform, opacity; }
  .p-inner { position: absolute; left: 72px; top: 226px; width: 858px; height: 1260px; display: flex; flex-direction: column; }
  .folio { display: none; }
  .ed-cover-num { font-size: 168px; line-height: 0.95; font-weight: 400; margin-top: 28px; letter-spacing: -0.04em; }
  .ed-cover-sub { font-size: 30px; color: #54534e; margin-top: 10px; line-height: 1.5; }
  .ed-cover-pic { margin-top: 34px; width: 100%; height: 730px; overflow: hidden; border: 1px solid rgba(25,25,23,0.12); }
  .ed-cover-pic img { width: 100%; height: 100%; object-fit: cover; }
  .ed-h { font-size: 54px; line-height: 1.12; margin-top: 32px; font-weight: 400; }
  .ed-k { font-family: "Helvetica Neue", "PingFang SC", sans-serif; font-size: 18px; letter-spacing: 0.18em; color: #74726c; margin-top: 8px; }
  .ed-hero { margin-top: 28px; width: 100%; height: 640px; overflow: hidden; }
  .ed-hero img { width: 100%; height: 100%; object-fit: cover; }
  .ed-note { margin-top: 26px; padding-top: 20px; border-top: 1px solid rgba(25,25,23,0.16); display: grid; grid-template-columns: 1fr 1.6fr; gap: 24px; }
  .ed-note-l { font-family: "Helvetica Neue", "PingFang SC", sans-serif; font-size: 19px; color: #74726c; line-height: 1.6; }
  .ed-note-r { font-size: 28px; line-height: 1.55; color: #191917; }
  .ed-dip { margin-top: 28px; position: relative; height: 920px; }
  .ed-dip-a { position: absolute; left: 0; top: 0; width: 610px; height: 470px; overflow: hidden; box-shadow: 0 18px 40px rgba(0,0,0,0.08); }
  .ed-dip-b { position: absolute; right: 0; bottom: 90px; width: 540px; height: 410px; overflow: hidden; box-shadow: 0 18px 40px rgba(0,0,0,0.1); border: 8px solid #f4f1ea; }
  .ed-dip img { width: 100%; height: 100%; object-fit: cover; }
  .ed-dip-cap { position: absolute; left: 0; bottom: 0; width: 858px; font-size: 26px; color: #474642; }
  .ed-tri { margin-top: 28px; display: grid; gap: 18px; }
  .ed-tri-top { width: 100%; height: 480px; overflow: hidden; }
  .ed-tri-bot { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; height: 340px; }
  .ed-tri img { width: 100%; height: 100%; object-fit: cover; }
  .ed-idx { margin-top: 32px; display: grid; gap: 18px; }
  .ed-row { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 14px; border-bottom: 1px solid rgba(25,25,23,0.12); font-size: 26px; }
  .ed-row span:last-child { font-family: "Helvetica Neue", sans-serif; font-size: 20px; color: #74726c; }
  .ed-back { margin-top: 180px; text-align: left; }
  .ed-back-pic { width: 100%; height: 500px; overflow: hidden; margin-bottom: 44px; }
  .ed-back-pic img { width: 100%; height: 100%; object-fit: cover; }
  .ed-back h2 { font-size: 56px; font-weight: 400; line-height: 1.25; }
  .ed-back p { font-family: "Helvetica Neue", sans-serif; font-size: 22px; color: #6a6863; margin-top: 18px; letter-spacing: 0.1em; }
</style></head>
<body><div id="stage">
  <div class="page" id="pg0"><div class="p-inner">
    <div class="folio"><span>ISSUE NO. 26</span><span>MONOGRAPH</span></div>
    <div class="ed-cover-num" id="e-yr"></div>
    <div class="ed-cover-sub" id="e-sub"></div>
    <div class="ed-cover-pic"><img id="e-p0" /></div>
  </div></div>

  <div class="page" id="pg1"><div class="p-inner">
    <div class="folio"><span>01 / WINTER COAST</span><span>PAGE 02</span></div>
    <div class="ed-h" id="e-h1"></div><div class="ed-k" id="e-k1"></div>
    <div class="ed-hero"><img id="e-p1" /></div>
    <div class="ed-note"><div class="ed-note-l" id="e-n1l"></div><div class="ed-note-r" id="e-n1r"></div></div>
  </div></div>

  <div class="page" id="pg2"><div class="p-inner">
    <div class="folio"><span>02 / NEW YORK</span><span>PAGE 03</span></div>
    <div class="ed-h" id="e-h2"></div>
    <div class="ed-dip">
      <div class="ed-dip-a" id="e-da"><img id="e-p2a" /></div>
      <div class="ed-dip-b" id="e-db"><img id="e-p2b" /></div>
      <div class="ed-dip-cap" id="e-c2"></div>
    </div>
  </div></div>

  <div class="page" id="pg3"><div class="p-inner">
    <div class="folio"><span>03 / GOLDEN RETURN</span><span>PAGE 04</span></div>
    <div class="ed-h" id="e-h3"></div>
    <div class="ed-tri">
      <div class="ed-tri-top"><img id="e-p3a" /></div>
      <div class="ed-tri-bot"><img id="e-p3b" /><img id="e-p3c" /></div>
    </div>
    <div class="ed-note"><div class="ed-note-l" id="e-n3l"></div><div class="ed-note-r" id="e-n3r"></div></div>
  </div></div>

  <div class="page" id="pg4"><div class="p-inner">
    <div class="folio"><span>04 / COLOPHON</span><span>PAGE 05</span></div>
    <div class="ed-h" id="e-h4"></div>
    <div class="ed-idx" id="e-idx"></div>
  </div></div>

  <div class="page" id="pg5"><div class="p-inner">
    <div class="folio"><span>END</span><span>YIWANG.PHOTOGRAPHY</span></div>
    <div class="ed-back">
      <div class="ed-back-pic"><img id="e-p5" /></div>
      <h2 id="e-end"></h2>
      <p>YIWANG.PHOTOGRAPHY · AFTERFRAME</p>
    </div>
  </div></div>
  <div id="safe-guide"></div>
</div>
<script>
const D = ${safeJson}; const zh = D.lang === "zh"; const P = D.photos;
${BASE_HELPERS}
if (D.safeGuide) document.getElementById("safe-guide").style.display = "block";
document.getElementById("e-yr").textContent = D.year;
document.getElementById("e-sub").textContent = D.title + " — " + D.subtitle;
document.getElementById("e-p0").src = pick(1).url;
const p1 = pick(2); document.getElementById("e-h1").textContent = p1.place || (zh ? "冬日海岸" : "Winter Coast");
document.getElementById("e-k1").textContent = p1.exif || ""; document.getElementById("e-p1").src = p1.url;
document.getElementById("e-n1l").textContent = zh ? "一月 · 加州海岸\\n雾气与低角度光线" : "January · California\\nCoastal mist & low light";
document.getElementById("e-n1r").textContent = p1.caption || D.subtitle;

const p2a = pick(9), p2b = pick(13);
document.getElementById("e-h2").textContent = zh ? "纽约，三次重逢" : "New York, Three Visits";
document.getElementById("e-p2a").src = p2a.url; document.getElementById("e-p2b").src = p2b.url;
document.getElementById("e-c2").textContent = (p2a.place || "") + " / " + (p2b.place || "") + " — " + (p2b.caption || "");

const p3a = pick(19), p3b = pick(20), p3c = pick(22);
document.getElementById("e-h3").textContent = zh ? "山雾、柏树与晚秋" : "Mist, Cypress & Late Gold";
document.getElementById("e-p3a").src = p3a.url; document.getElementById("e-p3b").src = p3b.url; document.getElementById("e-p3c").src = p3c.url;
document.getElementById("e-n3l").textContent = p3a.exif || "";
document.getElementById("e-n3r").textContent = p3b.caption || p3a.caption || "";

document.getElementById("e-h4").textContent = zh ? "2026 年度索引" : "2026 Archive Index";
const idxEl = document.getElementById("e-idx");
const rows = [
  [zh ? "全年拍摄" : "Total Captured", (D.stats.total_year_shots || D.stats.review_singles).toLocaleString()],
  [zh ? "年度初选单图" : "Shortlisted Singles", String(D.stats.review_singles)],
  [zh ? "活跃月份" : "Active Months", String(D.stats.active_months)],
  ...(D.stats.cameras || []).slice(0, 5).map(c => [c.name, c.count + (zh ? " 张" : " frames")]),
];
rows.forEach(([k, v]) => { const r = document.createElement("div"); r.className = "ed-row"; r.innerHTML = '<span>' + k + '</span><span>' + v + '</span>'; idxEl.appendChild(r); });

document.getElementById("e-p5").src = pick(24).url;
document.getElementById("e-end").textContent = zh ? "去一些地方，拍一些照。" : "Go places. Take photographs.";

waitImages();
window.__TOTAL_DURATION = 34.0;
const pages = [0,1,2,3,4,5].map(i => document.getElementById("pg"+i));
const times = [0, 5.2, 11.0, 17.0, 23.0, 28.6];

window.__seek = function(t) {
  pages.forEach((pg, i) => {
    const t0 = times[i];
    if (i === 0) {
      pg.style.transform = "scale(" + (1 - norm(t, 4.8, 6.0) * 0.04).toFixed(4) + ")";
      return;
    }
    const slide = easeInOut(norm(t, t0, t0 + 0.9));
    const pushBack = i < 5 ? norm(t, times[i+1], times[i+1] + 0.9) * 0.04 : 0;
    pg.style.transform = "translateY(" + ((1 - slide) * 1920).toFixed(1) + "px) scale(" + (1 - pushBack).toFixed(4) + ")";
  });
  // Subtle opposing drift on diptych spread
  const dp = norm(t, 11.5, 17.0);
  document.getElementById("e-da").style.transform = "translateY(" + (-dp * 22).toFixed(1) + "px)";
  document.getElementById("e-db").style.transform = "translateY(" + (dp * 22).toFixed(1) + "px)";
};
</script></body></html>`;
}

// ============================================================================
// 5. JOURNEY MAP (航线足迹 · 34s)
// Dark cartographic canvas with glowing SVG flight arcs between 2026 stops,
// live coordinates, and fanned photo card clusters popping out at each stop.
// ============================================================================
function buildJourneyMap(safeJson) {
  return `<!doctype html>
<html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; overflow: hidden; background: #080b12; color: #eef0f5;
    font-family: "Iowan Old Style", "Songti SC", "PingFang SC", Georgia, serif; -webkit-font-smoothing: antialiased; }
  #stage { position: relative; width: 1080px; height: 1920px; overflow: hidden;
    background: radial-gradient(circle at 50% 35%, #11192b 0%, #070a10 75%); }
  ${SAFE_GUIDE_CSS}
  #grid-bg { display: none; }
  #top-hdr { position: absolute; left: 72px; top: 235px; width: 858px; z-index: 30; }
  #top-k { display: none; }
  #top-t { font-size: 56px; color: #fff; }
  #map-box { position: absolute; left: 72px; top: 340px; width: 858px; height: 420px; border-radius: 12px;
    background: rgba(12, 18, 32, 0.72); overflow: hidden; z-index: 20; }
  #map-svg { width: 100%; height: 100%; }
  .arc { fill: none; stroke: #7cb3ff; stroke-width: 3; stroke-dasharray: 8 6; opacity: 0.35; }
  .arc-live { fill: none; stroke: #ffad5c; stroke-width: 4; stroke-linecap: round; filter: drop-shadow(0 0 8px rgba(255,173,92,0.8)); }
  .pin { fill: #fff; filter: drop-shadow(0 0 10px rgba(255,173,92,0.9)); }
  .pin-lbl { font-family: "Helvetica Neue", "PingFang SC", sans-serif; font-size: 16px; fill: rgba(238,240,245,0.78); }
  #stop-meta { position: absolute; left: 72px; top: 825px; width: 858px; z-index: 25; display: flex; justify-content: space-between; align-items: baseline; }
  #sm-city { font-size: 46px; color: #fff; }
  #sm-coord { font-family: "Courier New", monospace; font-size: 20px; color: #ffad5c; }
  #fan { position: absolute; left: 72px; top: 905px; width: 858px; height: 540px; z-index: 25; }
  .fcard { position: absolute; width: 470px; background: rgba(18,22,32,0.92); padding: 12px; border-radius: 10px;
    border: 1px solid rgba(255,255,255,0.18); box-shadow: 0 24px 60px rgba(0,0,0,0.65); }
  .fcard img { width: 100%; height: 340px; object-fit: cover; border-radius: 5px; display: block; }
  .fcard-cap { font-size: 21px; color: rgba(238,240,245,0.85); margin-top: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #final-banner { position: absolute; left: 72px; top: 910px; width: 858px; padding: 40px 36px; border-radius: 14px;
    background: rgba(12,18,32,0.86); border: 1px solid rgba(255,173,92,0.4); opacity: 0; z-index: 35; }
  #final-banner h2 { font-size: 50px; font-weight: 400; color: #fff; }
  #final-banner p { font-size: 26px; color: rgba(238,240,245,0.76); margin-top: 14px; line-height: 1.5; }
</style></head>
<body><div id="stage">
  <div id="grid-bg"></div>
  <div id="top-hdr"><div id="top-k"></div><div id="top-t"></div></div>
  <div id="map-box">
    <svg id="map-svg" viewBox="0 0 858 420">
      <!-- Stylized latitude/longitude rings -->
      <ellipse cx="429" cy="210" rx="380" ry="165" fill="none" stroke="rgba(124,179,255,0.12)" stroke-width="1"/>
      <line x1="0" y1="210" x2="858" y2="210" stroke="rgba(124,179,255,0.12)" stroke-width="1"/>
      <line x1="429" y1="0" x2="429" y2="420" stroke="rgba(124,179,255,0.12)" stroke-width="1"/>
      <path class="arc" d="M 420 205 Q 440 245 455 255 Q 610 150 745 180 Q 430 330 275 305 Q 170 265 115 225 Q 260 110 420 205"/>
      <path id="live-path" class="arc-live" d="M 420 205 Q 440 245 455 255 Q 610 150 745 180 Q 430 330 275 305 Q 170 265 115 225 Q 260 110 420 205"/>
      <g id="pins"></g>
    </svg>
  </div>
  <div id="stop-meta"><div id="sm-city"></div><div id="sm-coord"></div></div>
  <div id="fan">
    <div class="fcard" id="fc0"><img id="fi0"/><div class="fcard-cap" id="fp0"></div></div>
    <div class="fcard" id="fc1"><img id="fi1"/><div class="fcard-cap" id="fp1"></div></div>
    <div class="fcard" id="fc2"><img id="fi2"/><div class="fcard-cap" id="fp2"></div></div>
  </div>
  <div id="final-banner"><h2 id="fb-h"></h2><p id="fb-p"></p></div>
  <div id="safe-guide"></div>
</div>
<script>
const D = ${safeJson}; const zh = D.lang === "zh"; const P = D.photos;
${BASE_HELPERS}
if (D.safeGuide) document.getElementById("safe-guide").style.display = "block";
document.getElementById("top-k").textContent = D.year + (zh ? " · 航线足迹" : " · JOURNEY MAP");
document.getElementById("top-t").textContent = zh ? "这一年走过的地方" : "Places Along the Route";
document.getElementById("fb-h").textContent = zh ? "去一些地方，拍一些照。" : "Go places. Take photographs.";
document.getElementById("fb-p").textContent = zh ? "旧金山 · 大苏尔 · 纽约 · 毛伊岛 · 黄山 — yiwang.photography" : "San Francisco · Big Sur · New York · Maui · Huangshan — yiwang.photography";

const stops = [
  { name: zh ? "旧金山湾区" : "San Francisco Bay", coord: "37.77°N, 122.42°W", x: 420, y: 205, pics: [0, 1, 6], frac: 0.02 },
  { name: zh ? "大苏尔与加州海岸" : "Big Sur & Coast", coord: "36.27°N, 121.81°W", x: 455, y: 255, pics: [2, 4, 5], frac: 0.14 },
  { name: zh ? "纽约" : "New York City", coord: "40.76°N, 73.98°W", x: 745, y: 180, pics: [9, 13, 14], frac: 0.42 },
  { name: zh ? "夏威夷 · 毛伊岛" : "Maui, Hawaii", coord: "20.80°N, 156.33°W", x: 275, y: 305, pics: [18, 7, 3], frac: 0.72 },
  { name: zh ? "黄山 & 回归加州" : "Huangshan & Return", coord: "30.13°N, 118.17°E", x: 115, y: 225, pics: [19, 20, 22], frac: 0.98 },
];

const pinsG = document.getElementById("pins");
const pinEls = stops.map(s => {
  const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
  g.innerHTML = '<circle class="pin" cx="' + s.x + '" cy="' + s.y + '" r="6"/><text class="pin-lbl" x="' + (s.x + 12) + '" y="' + (s.y - 10) + '">' + s.name + '</text>';
  pinsG.appendChild(g);
  return g;
});

const livePath = document.getElementById("live-path");
const pathLen = livePath.getTotalLength();
livePath.style.strokeDasharray = String(pathLen);

waitImages();
window.__TOTAL_DURATION = 34.0;
const smCity = document.getElementById("sm-city"), smCoord = document.getElementById("sm-coord");
const fcards = [0,1,2].map(i => ({ box: document.getElementById("fc"+i), img: document.getElementById("fi"+i), cap: document.getElementById("fp"+i) }));
const finalBanner = document.getElementById("final-banner");
const fan = document.getElementById("fan");

window.__seek = function(t) {
  finalBanner.style.opacity = "0";
  fan.style.opacity = "1";

  // 5 stops from 2.0s .. 29.0s (5.4s each)
  if (t < 2.0) {
    livePath.style.strokeDashoffset = String(pathLen);
    smCity.textContent = zh ? "起点 · 旧金山" : "Origin · San Francisco";
    smCoord.textContent = "37.77°N, 122.42°W";
    fcards.forEach(c => { c.box.style.opacity = "0"; });
    return;
  }

  if (t < 29.0) {
    const si = Math.min(4, Math.floor((t - 2.0) / 5.4));
    const st = (t - 2.0) - si * 5.4;
    const stop = stops[si];
    const prevFrac = si === 0 ? 0 : stops[si - 1].frac;
    const draw = prevFrac + (stop.frac - prevFrac) * easeInOut(norm(st, 0, 1.1));
    livePath.style.strokeDashoffset = String(pathLen * (1 - draw));
    pinEls.forEach((p, idx) => { p.style.opacity = idx <= si ? "1" : "0.28"; });

    smCity.textContent = stop.name;
    smCoord.textContent = stop.coord;

    const layouts = [
      { x: 0, y: 70, rot: -5 },
      { x: 380, y: 95, rot: 5 },
      { x: 190, y: 20, rot: 0 },
    ];
    fcards.forEach((c, k) => {
      const ph = pick(stop.pics[k]);
      c.img.src = ph.url;
      c.cap.textContent = (ph.place || "") + (ph.caption ? " · " + ph.caption : "");
      const p = easeBack(norm(st, 0.75 + k * 0.25, 1.45 + k * 0.25));
      const out = easeInOut(norm(st, 4.85, 5.35));
      const L = layouts[k];
      c.box.style.opacity = String(clamp(p) * (1 - out));
      c.box.style.zIndex = String(k + 1);
      c.box.style.transform = "translate(" + L.x + "px," + (L.y + (1 - clamp(p)) * 80).toFixed(1) + "px) rotate(" + (L.rot * (1 - out)).toFixed(2) + "deg) scale(" + (0.85 + clamp(p) * 0.15).toFixed(4) + ")";
    });
    return;
  }

  // Finale 29.0 .. 34.0s
  livePath.style.strokeDashoffset = "0";
  pinEls.forEach(p => { p.style.opacity = "1"; });
  fan.style.opacity = "0";
  smCity.textContent = D.year + (zh ? " · 全年轨迹" : " · Complete Route");
  smCoord.textContent = "5 STOPS · 25 FRAMES";
  const fp = easeOut(norm(t, 29.2, 30.0));
  finalBanner.style.opacity = String(fp);
  finalBanner.style.transform = "translateY(" + ((1 - fp) * 36).toFixed(1) + "px)";
};
</script></body></html>`;
}

// ============================================================================
// 6. WRAPPED (年度报告 · 44s — the default music-app style film)
// ============================================================================
function buildWrapped(safeJson) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px; height: 1920px; overflow: hidden;
    background: #08080b; color: #f2f0eb;
    font-family: "Iowan Old Style", "Songti SC", "PingFang SC", Georgia, serif;
    -webkit-font-smoothing: antialiased;
  }
  #stage { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: #08080b; }
  #ambient {
    position: absolute; inset: -18%; pointer-events: none; z-index: 0;
    background:
      radial-gradient(620px 620px at 24% 28%, rgba(212, 114, 62, 0.34), transparent 70%),
      radial-gradient(680px 680px at 78% 70%, rgba(74, 116, 178, 0.26), transparent 72%);
    filter: blur(42px);
  }
  #vignette {
    position: absolute; inset: 0; pointer-events: none; z-index: 90;
    background: linear-gradient(180deg, rgba(6,6,9,0.52) 0%, transparent 16%, transparent 72%, rgba(6,6,9,0.78) 100%);
  }
  ${SAFE_GUIDE_CSS}
  .act { position: absolute; inset: 0; z-index: 10; opacity: 0; pointer-events: none; }
  .safe { position: absolute; left: 72px; top: 220px; width: 858px; height: 1280px; }
  #hud-top { display: none; }
  #hud-bar { display: none; }
  #hud-bar-fill { width: 100%; height: 100%; background: rgba(255,255,255,0.8); transform-origin: left; transform: scaleX(0); }
  #act1-bg { position: absolute; inset: 0; overflow: hidden; }
  #act1-bg img { width: 100%; height: 100%; object-fit: cover; filter: brightness(0.55) contrast(1.06); }
  #act1-flash { position: absolute; left: 72px; top: 340px; width: 858px; height: 920px; border-radius: 10px; overflow: hidden;
    box-shadow: 0 32px 90px rgba(0,0,0,0.65); border: 1px solid rgba(255,255,255,0.16); }
  #act1-flash img { width: 100%; height: 100%; object-fit: cover; }
  #act1-flash-tag { position: absolute; left: 24px; bottom: 24px; padding: 8px 16px; border-radius: 999px;
    background: rgba(8,8,11,0.65); font-family: "Helvetica Neue", sans-serif; font-size: 22px; letter-spacing: 0.14em; color: #fff; }
  #act1-cover { position: absolute; left: 72px; top: 320px; width: 858px; height: 1120px; display: flex; flex-direction: column; justify-content: center; }
  .big-year { font-size: 240px; line-height: 0.9; font-weight: 400; letter-spacing: -0.04em; color: #fff; text-shadow: 0 24px 60px rgba(0,0,0,0.5); }
  .cover-kicker { font-family: "Helvetica Neue", "PingFang SC", sans-serif; font-size: 22px; letter-spacing: 0.24em; text-transform: uppercase; color: rgba(255,255,255,0.72); margin-bottom: 18px; }
  .cover-title { font-size: 62px; line-height: 1.15; color: #fff; margin-top: 20px; }
  .cover-sub { font-size: 32px; line-height: 1.55; color: rgba(242,240,235,0.82); margin-top: 18px; max-width: 780px; }
  .stats-lead { font-size: 52px; line-height: 1.25; color: #fff; margin-top: 90px; }
  .stats-kicker { font-family: "Helvetica Neue", "PingFang SC", sans-serif; font-size: 21px; letter-spacing: 0.22em; color: rgba(255,255,255,0.56); margin-top: 70px; }
  .stat-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 56px; }
  .stat-card { padding: 36px 32px; border-radius: 16px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.14); backdrop-filter: blur(18px); }
  .stat-num { font-size: 86px; line-height: 1; font-variant-numeric: tabular-nums; color: #fff; }
  .stat-lbl { font-size: 26px; color: rgba(242,240,235,0.7); margin-top: 14px; }
  .stats-thumbs { display: flex; gap: 16px; margin-top: 56px; overflow: hidden; }
  .stats-thumbs img { width: 202px; height: 150px; object-fit: cover; border-radius: 8px; border: 1px solid rgba(255,255,255,0.16); opacity: 0.85; }
  .ch-header { margin-top: 24px; }
  .ch-pill { display: inline-block; font-family: "Helvetica Neue", "PingFang SC", sans-serif; font-size: 20px; letter-spacing: 0.16em; color: rgba(255,255,255,0.58); }
  .ch-title { font-size: 62px; line-height: 1.15; color: #fff; margin-top: 16px; }
  .ch-sub { font-size: 27px; line-height: 1.5; color: rgba(242,240,235,0.76); margin-top: 10px; }
  #strip3 { position: absolute; left: 0; top: 530px; width: 1080px; height: 760px; overflow: hidden; }
  #strip3-track { display: flex; gap: 28px; align-items: center; height: 100%; }
  .strip3-card { flex: none; width: 620px; background: rgba(18,18,22,0.86); border: 1px solid rgba(255,255,255,0.14); border-radius: 12px; padding: 16px; box-shadow: 0 24px 64px rgba(0,0,0,0.55); }
  .strip3-card img { width: 100%; height: 430px; object-fit: cover; border-radius: 6px; display: block; }
  .strip3-meta { margin-top: 14px; display: flex; justify-content: space-between; align-items: baseline; font-size: 24px; color: #fff; }
  .strip3-meta span:last-child { font-family: "Helvetica Neue", sans-serif; font-size: 18px; color: rgba(255,255,255,0.55); }
  #act3-hero { position: absolute; left: 72px; top: 520px; width: 858px; }
  #act3-hero img { width: 100%; height: 590px; object-fit: cover; border-radius: 10px; border: 1px solid rgba(255,255,255,0.18); box-shadow: 0 32px 84px rgba(0,0,0,0.65); }
  .hero-cap { font-size: 32px; color: #fff; margin-top: 24px; line-height: 1.45; }
  .hero-exif { font-family: "Helvetica Neue", "PingFang SC", sans-serif; font-size: 21px; color: rgba(255,255,255,0.55); margin-top: 10px; }
  #split-wrap { position: absolute; left: 72px; top: 495px; width: 858px; height: 870px; display: grid; grid-template-rows: 1fr 1fr; gap: 22px; }
  .split-pane { position: relative; overflow: hidden; border-radius: 12px; border: 1px solid rgba(255,255,255,0.16); box-shadow: 0 24px 60px rgba(0,0,0,0.55); }
  .split-pane img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .split-badge { position: absolute; left: 20px; bottom: 18px; padding: 8px 16px; border-radius: 999px; background: rgba(8,8,11,0.66); font-size: 22px; color: #fff; }
  #bento { position: absolute; left: 72px; top: 485px; width: 858px; height: 858px; display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(3, 1fr); gap: 14px; }
  .bento-cell { position: relative; overflow: hidden; border-radius: 8px; border: 1px solid rgba(255,255,255,0.14); background: #141418; }
  .bento-cell img { width: 100%; height: 100%; object-fit: cover; display: block; }
  #bento-spot { position: absolute; left: 72px; top: 485px; width: 858px; }
  #bento-spot img { width: 100%; height: 610px; object-fit: cover; border-radius: 10px; border: 1px solid rgba(255,255,255,0.2); box-shadow: 0 36px 96px rgba(0,0,0,0.72); }
  #wall-wrap { position: absolute; left: 0; top: 505px; width: 1080px; height: 790px; overflow: hidden; }
  #wall-track { display: flex; gap: 34px; align-items: center; height: 100%; }
  .wall-item { flex: none; width: 700px; display: flex; flex-direction: column; gap: 18px; }
  .wall-item img { width: 700px; height: 525px; object-fit: cover; border-radius: 10px; border: 1px solid rgba(255,255,255,0.16); box-shadow: 0 28px 72px rgba(0,0,0,0.6); }
  .wall-cap { font-size: 30px; color: #fff; }
  .wall-sub { font-family: "Helvetica Neue", "PingFang SC", sans-serif; font-size: 20px; color: rgba(255,255,255,0.56); }
  .chart-panel { margin-top: 40px; padding: 34px 30px; border-radius: 16px; background: rgba(18,18,24,0.74); border: 1px solid rgba(255,255,255,0.14); }
  .chart-h { font-size: 34px; color: #fff; margin-bottom: 26px; }
  .bars12 { display: grid; grid-template-columns: repeat(12, 1fr); gap: 10px; height: 290px; align-items: end; }
  .bcol { height: 100%; display: grid; grid-template-rows: 26px 1fr 28px; justify-items: center; gap: 8px; }
  .bval { font-family: "Helvetica Neue", sans-serif; font-size: 18px; color: rgba(255,255,255,0.65); }
  .btrack { width: 100%; max-width: 32px; height: 100%; border-radius: 999px; background: rgba(255,255,255,0.07); display: flex; align-items: flex-end; overflow: hidden; }
  .bfill { width: 100%; height: 0%; border-radius: 999px; background: rgba(242,240,235,0.48); }
  .bcol.peak .bfill { background: linear-gradient(180deg, #fff 0%, #e8894c 100%); }
  .bcol.peak .bval, .bcol.peak .blbl { color: #fff; font-weight: 600; }
  .blbl { font-family: "Helvetica Neue", "PingFang SC", sans-serif; font-size: 18px; color: rgba(255,255,255,0.56); }
  .cam-list { display: grid; gap: 20px; }
  .cam-row { display: grid; gap: 8px; }
  .cam-head { display: flex; align-items: baseline; gap: 12px; font-size: 24px; }
  .cam-rank { font-family: "Helvetica Neue", sans-serif; font-size: 19px; color: rgba(255,255,255,0.45); }
  .cam-cnt { margin-left: auto; font-family: "Helvetica Neue", sans-serif; font-size: 20px; color: rgba(255,255,255,0.62); }
  .cam-bar { height: 10px; border-radius: 999px; background: rgba(255,255,255,0.08); overflow: hidden; }
  .cam-bar-fill { height: 100%; width: 0%; border-radius: 999px; background: rgba(242,240,235,0.45); }
  .cam-row.top .cam-bar-fill { background: linear-gradient(90deg, #e8894c, #fff); }
  #mosaic-bg { position: absolute; inset: -80px; display: grid; grid-template-columns: repeat(5, 1fr); gap: 14px; align-content: center; }
  #mosaic-bg img { width: 100%; aspect-ratio: 4/3; object-fit: cover; border-radius: 6px; opacity: 0.42; filter: brightness(0.75); }
  #finale-card { position: absolute; left: 72px; top: 520px; width: 858px; padding: 54px 44px; border-radius: 18px; background: rgba(8,8,11,0.72); border: 1px solid rgba(255,255,255,0.18); backdrop-filter: blur(20px); }
  .fin-year { font-size: 26px; letter-spacing: 0.24em; color: rgba(255,255,255,0.62); font-family: "Helvetica Neue", sans-serif; }
  .fin-quote { font-size: 58px; line-height: 1.25; color: #fff; margin-top: 20px; }
  .fin-url { font-size: 28px; color: rgba(255,255,255,0.72); margin-top: 26px; font-family: "Helvetica Neue", sans-serif; letter-spacing: 0.06em; }
  .fin-tag { font-size: 21px; color: rgba(255,255,255,0.48); margin-top: 12px; font-family: "Helvetica Neue", "PingFang SC", sans-serif; }
</style>
</head>
<body>
<div id="stage">
  <div id="ambient"></div>
  <div id="hud-top"><span id="hud-left">2026</span><span id="hud-right">YI.WANG PHOTOGRAPHY</span></div>
  <div id="hud-bar"><div id="hud-bar-fill"></div></div>
  <div class="act" id="act1"><div id="act1-bg"><img id="act1-bg-img" src="" /></div><div id="act1-flash"><img id="act1-flash-img" src="" /><div id="act1-flash-tag">01 / 25</div></div><div id="act1-cover"><div class="cover-kicker" id="c-kicker"></div><div class="big-year" id="c-year"></div><div class="cover-title" id="c-title"></div><div class="cover-sub" id="c-sub"></div></div></div>
  <div class="act" id="act2"><div class="safe"><div class="stats-kicker" id="s-kicker"></div><div class="stats-lead" id="s-lead"></div><div class="stat-grid" id="stat-grid"></div><div class="stats-thumbs" id="stats-thumbs"></div></div></div>
  <div class="act" id="act3"><div class="safe"><div class="ch-header"><span class="ch-pill" id="a3-pill"></span><div class="ch-title" id="a3-title"></div><div class="ch-sub" id="a3-sub"></div></div></div><div id="strip3"><div id="strip3-track"></div></div><div id="act3-hero"><img id="a3-hero-img" src="" /><div class="hero-cap" id="a3-hero-cap"></div><div class="hero-exif" id="a3-hero-exif"></div></div></div>
  <div class="act" id="act4"><div class="safe"><div class="ch-header"><span class="ch-pill" id="a4-pill"></span><div class="ch-title" id="a4-title"></div><div class="ch-sub" id="a4-sub"></div></div></div><div id="split-wrap"><div class="split-pane" id="sp-top"><img id="sp-top-img" src="" /><div class="split-badge" id="sp-top-lbl"></div></div><div class="split-pane" id="sp-bot"><img id="sp-bot-img" src="" /><div class="split-badge" id="sp-bot-lbl"></div></div></div></div>
  <div class="act" id="act5"><div class="safe"><div class="ch-header"><span class="ch-pill" id="a5-pill"></span><div class="ch-title" id="a5-title"></div><div class="ch-sub" id="a5-sub"></div></div></div><div id="bento"></div><div id="bento-spot"><img id="bento-spot-img" src="" /><div class="hero-cap" id="bento-spot-cap"></div><div class="hero-exif" id="bento-spot-exif"></div></div></div>
  <div class="act" id="act6"><div class="safe"><div class="ch-header"><span class="ch-pill" id="a6-pill"></span><div class="ch-title" id="a6-title"></div><div class="ch-sub" id="a6-sub"></div></div></div><div id="wall-wrap"><div id="wall-track"></div></div></div>
  <div class="act" id="act7"><div class="safe"><div class="ch-header"><span class="ch-pill" id="a7-pill"></span><div class="ch-title" id="a7-title"></div></div><div class="chart-panel"><div class="chart-h" id="m-heading"></div><div class="bars12" id="bars12"></div></div><div class="chart-panel"><div class="chart-h" id="c-heading"></div><div class="cam-list" id="cam-list"></div></div></div></div>
  <div class="act" id="act8"><div id="mosaic-bg"></div><div id="finale-card"><div class="fin-year" id="f-year"></div><div class="fin-quote" id="f-quote"></div><div class="fin-url">yiwang.photography</div><div class="fin-tag" id="f-tag"></div></div></div>
  <div id="vignette"></div><div id="safe-guide"></div>
</div>
<script>
const D = ${safeJson}; const zh = D.lang === "zh"; const P = D.photos;
${BASE_HELPERS}
if (D.safeGuide) document.getElementById("safe-guide").style.display = "block";
document.getElementById("c-kicker").textContent = zh ? "摄影年度回顾" : "ANNUAL PHOTOGRAPHY REVIEW";
document.getElementById("c-year").textContent = D.year;
document.getElementById("c-title").textContent = D.title;
document.getElementById("c-sub").textContent = D.subtitle;
document.getElementById("act1-bg-img").src = (P.find(p => p.place.includes("曼哈顿中城") || p.place.includes("Midtown")) || pick(0)).url;
document.getElementById("s-kicker").textContent = zh ? "这一年的刻度" : "YEAR IN NUMBERS";
document.getElementById("s-lead").textContent = zh ? "十二个月，追着天气、城市与安静的光线走过。" : "Twelve months of chasing weather, cities, and quiet light.";
const statEls = [
  { val: D.stats.total_year_shots || D.stats.review_singles, lbl: zh ? "全年拍下照片" : "Photographs captured" },
  { val: D.stats.review_singles, lbl: zh ? "年度初选单图" : "Shortlisted singles" },
  { val: D.stats.curated_count, lbl: zh ? "本片精选画面" : "Moments in this reel" },
  { val: D.stats.active_months, lbl: zh ? "活跃拍摄月份" : "Active months" },
].map(st => { const card = document.createElement("div"); card.className = "stat-card"; card.innerHTML = '<div class="stat-num">0</div><div class="stat-lbl">' + st.lbl + '</div>'; document.getElementById("stat-grid").appendChild(card); return { card, num: card.querySelector(".stat-num"), target: st.val }; });
const thumbsEl = document.getElementById("stats-thumbs");
[0, 5, 13, 19].forEach(i => { const img = document.createElement("img"); img.src = pick(i).url; thumbsEl.appendChild(img); });
const ch1 = D.chapters[0], ch2 = D.chapters[1], ch3 = D.chapters[2], ch4 = D.chapters[3], ch5 = D.chapters[4];
document.getElementById("a3-pill").textContent = ch1 ? (ch1.numeral + " · " + ch1.months) : "I";
document.getElementById("a3-title").textContent = ch1 ? ch1.title : (zh ? "海岸与晨昏" : "Coast & Light");
document.getElementById("a3-sub").textContent = ch1 ? ch1.subtitle : "";
const stripTrack = document.getElementById("strip3-track");
[0,1,2,3].forEach(i => { const ph = pick(i); const c = document.createElement("div"); c.className = "strip3-card"; c.innerHTML = '<img src="' + ph.url + '" /><div class="strip3-meta"><span>' + (ph.place || "") + '</span><span>0' + (i+1) + '</span></div>'; stripTrack.appendChild(c); });
const a3Hero = pick(5); document.getElementById("a3-hero-img").src = a3Hero.url; document.getElementById("a3-hero-cap").textContent = a3Hero.caption || a3Hero.place; document.getElementById("a3-hero-exif").textContent = a3Hero.exif;
document.getElementById("a4-pill").textContent = ch2 ? (ch2.numeral + " · " + ch2.months) : "II";
document.getElementById("a4-title").textContent = ch2 ? ch2.title : (zh ? "光与高度" : "Light & Altitude");
document.getElementById("a4-sub").textContent = ch2 ? ch2.subtitle : "";
const sp1 = pick(7), sp2 = pick(8); document.getElementById("sp-top-img").src = sp1.url; document.getElementById("sp-top-lbl").textContent = sp1.place || ""; document.getElementById("sp-bot-img").src = sp2.url; document.getElementById("sp-bot-lbl").textContent = sp2.place || "";
document.getElementById("a5-pill").textContent = ch3 ? (ch3.numeral + " · " + ch3.months) : "III";
document.getElementById("a5-title").textContent = ch3 ? ch3.title : (zh ? "城市合集" : "City Contact Sheet");
document.getElementById("a5-sub").textContent = ch3 ? ch3.subtitle : "";
const bentoEl = document.getElementById("bento"), bentoCells = [];
for (let k = 0; k < 9; k++) { const cell = document.createElement("div"); cell.className = "bento-cell"; cell.innerHTML = '<img src="' + pick(9+k).url + '" />'; bentoEl.appendChild(cell); bentoCells.push(cell); }
const spotPh = pick(13); document.getElementById("bento-spot-img").src = spotPh.url; document.getElementById("bento-spot-cap").textContent = spotPh.caption || spotPh.place; document.getElementById("bento-spot-exif").textContent = spotPh.exif;
document.getElementById("a6-pill").textContent = (ch4 && ch5) ? ("IV – V · " + ch4.months + " / " + ch5.months) : "IV";
document.getElementById("a6-title").textContent = zh ? "岛屿、山雾与归途" : "Islands, Mist & Return";
document.getElementById("a6-sub").textContent = zh ? "从毛伊岛云海到黄山深秋，再回到加州十一月的金色海岸。" : "From Maui clouds and autumn mist back to golden November coast.";
const wallTrack = document.getElementById("wall-track");
[18,19,20,21,22,23,24].forEach(i => { const ph = pick(i); const it = document.createElement("div"); it.className = "wall-item"; it.innerHTML = '<img src="' + ph.url + '" /><div class="wall-cap">' + (ph.place || "") + (ph.caption ? " · " + ph.caption : "") + '</div><div class="wall-sub">' + (ph.exif || "") + '</div>'; wallTrack.appendChild(it); });
document.getElementById("a7-pill").textContent = zh ? "年度数据报告" : "ANNUAL REPORT";
document.getElementById("a7-title").textContent = zh ? "快门节奏与主力器材" : "Shutter Rhythm & Gear";
const mLabels = zh ? ["1","2","3","4","5","6","7","8","9","10","11","12"] : ["J","F","M","A","M","J","J","A","S","O","N","D"];
const maxM = Math.max(1, ...D.stats.months.map(m => m.count));
const peakIdx = D.stats.peak_month ? Number(D.stats.peak_month.slice(5, 7)) - 1 : -1;
document.getElementById("m-heading").textContent = peakIdx >= 0 ? (zh ? (peakIdx + 1) + " 月是今年最活跃的月份（" + D.stats.months[peakIdx].count + " 张）" : "Peak month: Month " + (peakIdx + 1)) : (zh ? "月度拍摄分布" : "Monthly Distribution");
const barFills = D.stats.months.map((m, i) => { const col = document.createElement("div"); col.className = "bcol" + (i === peakIdx ? " peak" : ""); const pct = m.count ? Math.max(5, Math.round((m.count / maxM) * 100)) : 0; col.innerHTML = '<span class="bval">' + (m.count || "") + '</span><div class="btrack"><div class="bfill"></div></div><span class="blbl">' + mLabels[i] + '</span>'; document.getElementById("bars12").appendChild(col); return { fill: col.querySelector(".bfill"), pct, i }; });
const topCams = (D.stats.cameras || []).slice(0, 5), maxC = Math.max(1, ...topCams.map(c => c.count));
document.getElementById("c-heading").textContent = topCams[0] ? (zh ? "主力机身：" + topCams[0].name : "Top Camera: " + topCams[0].name) : (zh ? "年度器材" : "Top Cameras");
const camFills = topCams.map((c, i) => { const row = document.createElement("div"); row.className = "cam-row" + (i === 0 ? " top" : ""); const pct = Math.max(10, Math.round((c.count / maxC) * 100)); row.innerHTML = '<div class="cam-head"><span class="cam-rank">0' + (i+1) + '</span><span>' + c.name + '</span><span class="cam-cnt">' + c.count + (zh ? " 张" : "") + '</span></div><div class="cam-bar"><div class="cam-bar-fill"></div></div>'; document.getElementById("cam-list").appendChild(row); return { fill: row.querySelector(".cam-bar-fill"), pct, i }; });
const mosaicEl = document.getElementById("mosaic-bg"); for (let i = 0; i < 25; i++) { const img = document.createElement("img"); img.src = pick(i).url; mosaicEl.appendChild(img); }
document.getElementById("f-year").textContent = D.year + " · YI.WANG PHOTOGRAPHY";
document.getElementById("f-quote").textContent = zh ? "去一些地方，拍一些照。" : "Go places. Take photographs.";
document.getElementById("f-tag").textContent = zh ? "使用 AfterFrame 选片 · AI Agent 自动剪辑" : "Curated in AfterFrame · Edited by AI Agent";
waitImages();
window.__TOTAL_DURATION = 44.0;
const acts = { 1: act1, 2: act2, 3: act3, 4: act4, 5: act5, 6: act6, 7: act7, 8: act8 };
const hudLeft = document.getElementById("hud-left"), hudFill = document.getElementById("hud-bar-fill"), ambient = document.getElementById("ambient");
const flashImg = document.getElementById("act1-flash-img"), flashTag = document.getElementById("act1-flash-tag"), flashBox = document.getElementById("act1-flash"), coverBox = document.getElementById("act1-cover"), bgImg = document.getElementById("act1-bg-img");
window.__seek = function(t) {
  hudFill.style.transform = "scaleX(" + clamp(t / window.__TOTAL_DURATION).toFixed(4) + ")";
  ambient.style.transform = "translate(" + (Math.sin(t * 0.4) * 35).toFixed(1) + "px," + (Math.cos(t * 0.3) * 35).toFixed(1) + "px)";
  for (const k in acts) { acts[k].style.opacity = "0"; acts[k].style.transform = "none"; acts[k].style.clipPath = "none"; }
  if (t < 4.5) {
    hudLeft.textContent = D.year; acts[1].style.opacity = "1";
    if (t < 1.85) { const idx = Math.min(9, Math.floor(t / 0.185)); const lp = (t % 0.185) / 0.185; flashImg.src = pick(idx * 2).url; flashTag.textContent = String(idx+1).padStart(2,"0") + " / " + String(P.length).padStart(2,"0"); flashBox.style.opacity = "1"; flashBox.style.transform = "scale(" + (1.06 - lp * 0.06).toFixed(4) + ")"; coverBox.style.opacity = "0"; bgImg.style.transform = "scale(1.18)"; }
    else { const p = easeOut(norm(t, 1.85, 2.65)), out = easeInOut(norm(t, 3.85, 4.45)); flashBox.style.opacity = String(1 - easeOut(norm(t, 1.85, 2.15))); coverBox.style.opacity = String(p * (1 - out)); coverBox.style.transform = "translateY(" + ((1 - p) * 56 - out * 40).toFixed(1) + "px)"; bgImg.style.transform = "scale(" + (1.16 - norm(t, 1.85, 4.4) * 0.12).toFixed(4) + ")"; if (out > 0) acts[1].style.clipPath = "inset(0 0 " + (out * 100).toFixed(2) + "% 0)"; }
  }
  if (t >= 3.9 && t < 8.6) {
    hudLeft.textContent = zh ? "年度概览" : "OVERVIEW"; const enter = easeOut(norm(t, 3.9, 4.65)), exit = easeInOut(norm(t, 7.8, 8.45));
    acts[2].style.opacity = String(enter * (1 - exit)); acts[2].style.transform = "translateX(" + (-exit * 1080).toFixed(1) + "px)";
    statEls.forEach((s, i) => { const p = easeOut(norm(t, 4.2 + i * 0.18, 5.5 + i * 0.18)); s.card.style.opacity = String(p); s.card.style.transform = "translateY(" + ((1 - p) * 44).toFixed(1) + "px)"; s.num.textContent = Math.round(s.target * p).toLocaleString(); });
    thumbsEl.style.transform = "translateX(" + (-norm(t, 4.2, 8.2) * 80).toFixed(1) + "px)";
  }
  if (t >= 7.9 && t < 14.6) {
    hudLeft.textContent = ch1 ? (ch1.numeral + " · " + ch1.title) : "I"; const enter = easeInOut(norm(t, 7.9, 8.55)), exit = easeInOut(norm(t, 13.8, 14.45));
    acts[3].style.opacity = String(enter * (1 - exit)); acts[3].style.transform = "translateX(" + ((1 - enter) * 1080).toFixed(1) + "px)";
    const stripOut = easeInOut(norm(t, 11.1, 11.75)); document.getElementById("strip3").style.opacity = String(1 - stripOut);
    stripTrack.style.transform = "translateX(" + (72 - norm(t, 8.2, 11.6) * 1560).toFixed(1) + "px)";
    const heroIn = easeOut(norm(t, 11.3, 12.1)), heroBox = document.getElementById("act3-hero");
    heroBox.style.opacity = String(heroIn); heroBox.style.transform = "scale(" + (0.9 + heroIn * 0.1).toFixed(4) + ") translateY(" + ((1 - heroIn) * 48).toFixed(1) + "px)";
    if (exit > 0) acts[3].style.clipPath = "inset(0 " + (exit * 100).toFixed(2) + "% 0 0)";
  }
  if (t >= 13.9 && t < 19.6) {
    hudLeft.textContent = ch2 ? (ch2.numeral + " · " + ch2.title) : "II"; const enter = easeOut(norm(t, 13.9, 14.5)), exit = easeInOut(norm(t, 18.8, 19.45));
    acts[4].style.opacity = String(enter * (1 - exit));
    const pTop = easeOut(norm(t, 14.1, 15.1)), pBot = easeOut(norm(t, 14.45, 15.45)), drift = norm(t, 14.5, 19.2);
    document.getElementById("sp-top").style.clipPath = "inset(0 " + ((1 - pTop) * 100).toFixed(2) + "% 0 0)";
    document.getElementById("sp-bot").style.clipPath = "inset(0 0 0 " + ((1 - pBot) * 100).toFixed(2) + "%)";
    document.getElementById("sp-top-img").style.transform = "scale(" + (1.08 - drift * 0.08).toFixed(4) + ")";
    document.getElementById("sp-bot-img").style.transform = "scale(" + (1.0 + drift * 0.08).toFixed(4) + ")";
    acts[4].style.transform = "scale(" + (1 + exit * 0.08).toFixed(4) + ")";
  }
  if (t >= 18.9 && t < 27.6) {
    hudLeft.textContent = ch3 ? (ch3.numeral + " · " + ch3.title) : "III"; const enter = easeOut(norm(t, 18.9, 19.55)), exit = easeInOut(norm(t, 26.8, 27.45));
    acts[5].style.opacity = String(enter * (1 - exit)); const spotIn = easeInOut(norm(t, 23.6, 24.4));
    bentoEl.style.opacity = String(1 - spotIn); bentoEl.style.transform = "scale(" + (1 + spotIn * 0.14).toFixed(4) + ")";
    bentoCells.forEach((cell, idx) => { const cp = easeOut(norm(t, 19.3 + idx * 0.22, 19.95 + idx * 0.22)); cell.style.opacity = String(cp); cell.style.transform = "scale(" + (0.82 + cp * 0.18).toFixed(4) + ") translateY(" + ((1 - cp) * 28).toFixed(1) + "px)"; });
    const spotBox = document.getElementById("bento-spot"); spotBox.style.opacity = String(spotIn); spotBox.style.transform = "scale(" + (0.9 + spotIn * 0.1 + norm(t, 24.4, 27.2) * 0.03).toFixed(4) + ")";
    if (exit > 0) acts[5].style.clipPath = "inset(" + (exit * 100).toFixed(2) + "% 0 0 0)";
  }
  if (t >= 26.9 && t < 34.2) {
    hudLeft.textContent = zh ? "IV–V · 岛屿与归途" : "IV–V · RETURN"; const enter = easeOut(norm(t, 26.9, 27.6)), exit = easeInOut(norm(t, 33.4, 34.05));
    acts[6].style.opacity = String(enter * (1 - exit)); wallTrack.style.transform = "translateX(" + (72 - norm(t, 27.2, 33.8) * 4250).toFixed(1) + "px)";
  }
  if (t >= 33.5 && t < 39.6) {
    hudLeft.textContent = zh ? "年度数据" : "DATA REPORT"; const enter = easeOut(norm(t, 33.5, 34.2)), exit = easeInOut(norm(t, 38.8, 39.45));
    acts[7].style.opacity = String(enter * (1 - exit)); acts[7].style.transform = "translateY(" + ((1 - enter) * 60 - exit * 50).toFixed(1) + "px)";
    barFills.forEach(b => { b.fill.style.height = (b.pct * easeOut(norm(t, 34.0 + b.i * 0.08, 35.1 + b.i * 0.08))).toFixed(1) + "%"; });
    camFills.forEach(c => { c.fill.style.width = (c.pct * easeOut(norm(t, 35.1 + c.i * 0.14, 36.3 + c.i * 0.14))).toFixed(1) + "%"; });
  }
  if (t >= 38.9) {
    hudLeft.textContent = D.year; const enter = easeOut(norm(t, 38.9, 39.9)), p = norm(t, 39.0, 44.0);
    acts[8].style.opacity = String(enter); mosaicEl.style.transform = "scale(" + (1.28 - p * 0.24).toFixed(4) + ") translateY(" + (-p * 42).toFixed(1) + "px)";
    const fc = document.getElementById("finale-card"), fop = easeOut(norm(t, 39.5, 40.5)); fc.style.opacity = String(fop); fc.style.transform = "translateY(" + ((1 - fop) * 36).toFixed(1) + "px)";
  }
};
</script>
</body>
</html>`;
}
