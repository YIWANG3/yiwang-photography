// Map page: Google Maps on its vector renderer, with clustered photo markers. Clicking a marker, or a cluster
// that cannot split further, opens a strip of the photos there; a thumbnail in the strip opens the shared
// lightbox.
// Moving about is meant to feel continuous. The vector renderer zooms smoothly (fractional zoom, drawn every
// frame) and the markers are HTML elements that follow the map in every frame, instead of pictures redrawn
// once a zoom has finished. A cluster is entered with one camera move: the map zooms in while the cluster slides
// to the centre. Markers fade and grow in as they appear (a cluster splitting, a new cluster forming), and a
// cluster's photographs are fetched as the camera starts to move, so they arrive as pictures.
// The map's look comes with its map ID (data-map-id; Google's demo ID when there is none): cloud styling, in
// light or dark to follow the site's theme. A theme switch rebuilds the map where it was.
import { Loader } from "@googlemaps/js-api-loader";
import { MarkerClusterer, SuperClusterAlgorithm } from "@googlemaps/markerclusterer";
import { openLightbox } from "./lightbox.js";
import { t, pick } from "../i18n/ui.js";
import { calm } from "./motion.js";

let instance = null;
const PIN = 44, CLUSTER = 56;

async function init() {
  const page = document.querySelector(".map-page");
  if (!page || instance?.page === page) return;
  const key = page.dataset.key;
  if (!key) return;
  instance = { page, off: () => {} }; // claimed: a second page-load for this page does nothing
  const points = JSON.parse(page.dataset.points);
  const base = page.dataset.base;
  const canvas = document.getElementById("map");
  const panel = document.getElementById("map-panel");
  const strip = document.getElementById("map-strip");
  const panelTitle = document.getElementById("map-panel-title");
  const isDark = () => document.documentElement.dataset.theme === "dark";

  const loader = new Loader({ apiKey: key, version: "weekly" });
  const { Map: GMap, RenderingType } = await loader.importLibrary("maps");
  const { AdvancedMarkerElement } = await loader.importLibrary("marker");
  const { ColorScheme } = await loader.importLibrary("core");
  if (instance?.page !== page) return; // left the page while the API loaded

  // --- Markers: a photograph in a ring; a cluster also carries its count. Built once and reused.
  function pin(thumb, size, { count = 0, approx = false } = {}) {
    const anchor = document.createElement("div"); anchor.className = "pm-at"; // centres the circle on the place
    const el = document.createElement("div");
    el.className = `pm${count ? " pm-group" : ""}${approx ? " pm-approx" : ""}`;
    el.style.setProperty("--s", `${size}px`);
    const img = new Image(); img.alt = ""; img.decoding = "async"; img.loading = "lazy"; img.draggable = false;
    img.addEventListener("load", () => img.classList.add("on"), { once: true });
    img.src = thumb;
    el.append(img);
    if (count) el.append(Object.assign(document.createElement("b"), { textContent: String(count) }));
    anchor.append(el);
    return anchor;
  }
  // The one under the pointer comes to the front, so overlapping pictures can be looked at one by one.
  function front(m, z) {
    m.zIndex = z;
    m.content.addEventListener("mouseenter", () => { m.zIndex = 100000; });
    m.content.addEventListener("mouseleave", () => { m.zIndex = z; });
  }
  const markers = points.map((p) => {
    const m = new AdvancedMarkerElement({ position: { lat: p.lat, lng: p.lng }, content: pin(p.thumb, PIN, { approx: p.approx }), title: pick(p, "label"), gmpClickable: true });
    m.addEventListener("gmp-click", () => showStrip([p], pick(p, "label"), m.position));
    front(m, 1);
    m.__p = p;
    return m;
  });

  // --- The map, and the camera.
  let map = null, clusterer = null, flight = 0;
  // Initial view: the shortest arc that holds every place, which may cross the antimeridian (Tokyo, San Francisco
  // and Vienna fit together only with the Pacific in the middle), as large as the map allows. When even the
  // farthest zoom cannot hold the whole arc (a narrow window), the view centres on where most photographs are.
  // Worked out here rather than by fitBounds, whose answer across the antimeridian varies with the window.
  function overview(then) {
    const lngs = points.map((p) => p.lng).sort((a, b) => a - b);
    let gapStart = lngs[lngs.length - 1], gapEnd = lngs[0] + 360, maxGap = gapEnd - gapStart;
    for (let i = 0; i < lngs.length - 1; i++) if (lngs[i + 1] - lngs[i] > maxGap) { maxGap = lngs[i + 1] - lngs[i]; gapStart = lngs[i]; gapEnd = lngs[i + 1]; }
    const arc = Math.max(1, 360 - maxGap), norm = (l) => ((l + 540) % 360) - 180, lats = points.map((p) => p.lat);
    const north = toW({ lat: Math.max(...lats), lng: 0 }).y, south = toW({ lat: Math.min(...lats), lng: 0 }).y;
    // The left edge fades into the index (--map-fade): the view is fitted to the clear part, right of it.
    const fade = parseFloat(getComputedStyle(page).getPropertyValue("--map-fade")) || 0;
    const pad = 48, left = pad + fade, w = Math.max(1, canvas.clientWidth - left - pad), h = Math.max(1, canvas.clientHeight - pad * 2);
    const zx = Math.log2((w / 256) * (360 / arc)), zy = Math.log2(h / 256 / Math.max(1e-6, south - north));
    const least = map.get("minZoom") ?? 2, fits = zx >= least;
    const offsets = points.map((p) => ((p.lng - gapEnd) % 360 + 360) % 360);
    const lng = fits ? norm(gapEnd + arc / 2) : norm(gapEnd + offsets.reduce((a, b) => a + b, 0) / offsets.length);
    const lat = fromW({ x: 0.5, y: (north + south) / 2 }).lat, zoom = Math.max(least, Math.min(zx, zy, 6));
    const shift = ((left - pad) / 2 / (256 * 2 ** zoom)) * 360; // the clear part's middle is right of the map's middle
    map.moveCamera({ center: { lat, lng: norm(lng - shift) }, zoom });
    google.maps.event.addListenerOnce(map, "idle", () => then?.());
  }
  // Web Mercator, in units of the world's width: where the camera actually moves.
  const toW = (ll) => { const s = Math.sin((ll.lat * Math.PI) / 180); return { x: (ll.lng + 180) / 360, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) }; };
  const fromW = (w) => ({ lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * w.y))) * 180) / Math.PI, lng: ((((w.x * 360 - 180) + 540) % 360) - 180) });
  const ll = (v) => (typeof v.lat === "function" ? { lat: v.lat(), lng: v.lng() } : v);
  function stopFlight() { flight++; }
  // Zoomed all the way out, the world still fills the map from top to bottom (no empty bands in a tall window).
  function fillHeight() { map?.setOptions({ minZoom: Math.max(2, Math.log2(canvas.clientHeight / 256)) }); }
  window.addEventListener("resize", fillHeight);
  // One camera move to (center, zoom): the target travels straight across the screen to the middle while the map
  // zooms, so it stays in view the whole way (a plain blend of centre and zoom would swing it off screen).
  function flyTo(center, zoom, length, then) {
    const run = ++flight, a = toW(ll(map.getCenter())), b = toW(ll(center)), z0 = map.getZoom(), z1 = Math.max(2, Math.min(21, zoom));
    if (b.x - a.x > 0.5) b.x -= 1; else if (a.x - b.x > 0.5) b.x += 1; // the short way round
    if (calm()) { map.moveCamera({ center, zoom: z1 }); then?.(); return; }
    const ms = length ?? Math.min(1100, 380 + 110 * Math.abs(z1 - z0)), t0 = performance.now();
    const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
    const frame = (now) => {
      if (run !== flight) return;
      const k = Math.min(1, (now - t0) / ms), e = ease(k), z = z0 + (z1 - z0) * e;
      const f = Math.pow(2, z0 - z) * (1 - e); // how far the target still is from the middle, on screen, as a share of where it began
      map.moveCamera({ center: fromW({ x: b.x + (a.x - b.x) * f, y: b.y + (a.y - b.y) * f }), zoom: z });
      if (k < 1) requestAnimationFrame(frame); else then?.();
    };
    requestAnimationFrame(frame);
  }
  function zoomToFit(bounds, pad = 80) {
    const r = canvas.getBoundingClientRect(), w = Math.max(1, r.width - pad * 2), h = Math.max(1, r.height - pad * 2);
    const ne = toW(ll(bounds.getNorthEast())), sw = toW(ll(bounds.getSouthWest()));
    const fx = Math.max(1e-9, ((ne.x - sw.x) % 1 + 1) % 1 || 1e-9), fy = Math.max(1e-9, Math.abs(sw.y - ne.y));
    return Math.min(Math.log2(w / 256 / fx), Math.log2(h / 256 / fy));
  }
  // Arriving from a series' page (?series=slug): from the whole map the camera goes to where the series was made.
  // All in one spot (a series placed at its location), its photographs open at once.
  function focusSeries(slug) {
    const ps = points.filter((p) => p.slug === slug); if (!ps.length) return;
    const b = new google.maps.LatLngBounds(); for (const p of ps) b.extend({ lat: p.lat, lng: p.lng });
    const ne = b.getNorthEast(), sw = b.getSouthWest(), spot = Math.max(Math.abs(ne.lat() - sw.lat()), Math.abs(ne.lng() - sw.lng())) < 0.0004;
    fetchIn(b);
    const zoom = spot ? 12 : Math.min(15, zoomToFit(b));
    flyTo(b.getCenter(), zoom, Math.min(1800, 700 + 110 * Math.abs(zoom - map.getZoom())), () => { if (spot) showStrip(ps, pick(ps[0], "series"), b.getCenter()); });
  }
  // Photographs about to come into view are fetched now, a few at a time, so they arrive as pictures.
  const fetched = new Set(), queue = []; let fetching = 0;
  function fetchIn(bounds, limit = 60) {
    let n = 0;
    for (const p of points) if (n < limit && !fetched.has(p.thumb) && bounds.contains({ lat: p.lat, lng: p.lng })) { fetched.add(p.thumb); queue.unshift(p.thumb); n++; }
    pump();
  }
  function pump() {
    while (fetching < 8 && queue.length) {
      fetching++;
      const im = new Image(); im.decoding = "async";
      im.onload = im.onerror = () => { fetching--; pump(); };
      im.src = queue.shift();
    }
  }

  function mount(camera) {
    canvas.replaceChildren();
    map = new GMap(canvas, {
      mapId: page.dataset.mapId || "DEMO_MAP_ID",
      renderingType: RenderingType.VECTOR,
      colorScheme: isDark() ? ColorScheme.DARK : ColorScheme.LIGHT,
      backgroundColor: isDark() ? "#101214" : "#dde3e6",
      center: camera?.center ?? { lat: 35.6586, lng: 139.7454 },
      zoom: camera?.zoom ?? 3,
      minZoom: 2,
      disableDefaultUI: true, // zoom has its own buttons in the page (.map-zoom); phones pinch
      gestureHandling: "greedy",
      clickableIcons: false,
      isFractionalZoomEnabled: true,
    });
    // Not past the poles (the vector map would show blank space beyond them); east-west still wraps freely. Set once
    // the first view is in place: as an option from the start it would make that view (across the Pacific) refuse
    // to span the antimeridian.
    const poles = () => map.setOptions({ restriction: { latLngBounds: { north: 85, south: -85, west: -180, east: 180 }, strictBounds: true } });
    fillHeight();
    if (camera?.type) map.setMapTypeId(camera.type);
    else { let saved = null; try { saved = localStorage.getItem("mapType"); } catch {} if (saved === "hybrid") setType("hybrid"); }
    if (!camera && points.length) overview(() => { poles(); const s = new URLSearchParams(location.search).get("series"); if (s) setTimeout(() => focusSeries(s), 350); });
    else poles();

    clusterer = new MarkerClusterer({
      map, markers,
      algorithm: new SuperClusterAlgorithm({ radius: 84, maxZoom: 16 }),
      renderer: {
        render({ count, position, markers: ms }) {
          const approx = ms.every((mk) => mk.__p.approx); // dashed only when nothing in it is exact
          const m = new AdvancedMarkerElement({ position, content: pin(ms[0].__p.thumb, CLUSTER, { count, approx }), gmpClickable: true });
          front(m, 1000 + count);
          return m;
        },
      },
      onClusterClick(_e, cluster) {
        const b = cluster.bounds, ne = b?.getNorthEast(), sw = b?.getSouthWest();
        const span = b ? Math.max(Math.abs(ne.lat() - sw.lat()), Math.abs(ne.lng() - sw.lng())) : 0;
        // Already as close as clusters go, or all in one spot (zooming would never split it): show the photographs.
        if (map.getZoom() >= 16 || span < 0.0004) {
          const ps = cluster.markers.map((mk) => mk.__p);
          showStrip(ps, ps.every((p) => p.label === ps[0].label) ? pick(ps[0], "label") : ps.every((p) => p.slug === ps[0].slug) ? pick(ps[0], "series") : t().photographs(ps.length), cluster.position);
        } else {
          fetchIn(b);
          flyTo(b.getCenter(), Math.min(17, zoomToFit(b)));
        }
      },
    });
    map.addListener("dragstart", stopFlight);
    map.addListener("click", () => openPanel(false));
    probe.setMap(map);
  }

  // --- The photographs at a place, in a panel along the bottom.
  // The panel covers the bottom of the map: the place it is about is moved up above it if it would be hidden.
  const probe = new google.maps.OverlayView();
  probe.onAdd = probe.draw = probe.onRemove = () => {};
  function keepAbovePanel(at) {
    const proj = probe.getProjection(); if (!at || !proj) return;
    const pt = proj.fromLatLngToContainerPixel(at), w = canvas.clientWidth, h = canvas.clientHeight, top = h - panel.offsetHeight - 44 - 24;
    if (!pt || pt.x < 0 || pt.x > w || pt.y < 0 || pt.y > h) return; // only a place that is on screen is nudged
    if (pt.y > top) map.panBy(0, pt.y - top + 24);
  }
  function openPanel(open) {
    panel.toggleAttribute("data-open", open);
    panel.setAttribute("aria-hidden", String(!open));
  }
  function showStrip(ps, title, at) {
    if (panel.hasAttribute("data-open")) { strip.setAttribute("data-changing", ""); setTimeout(() => { fill(ps, title); strip.removeAttribute("data-changing"); }, 140); }
    else fill(ps, title);
    openPanel(true);
    requestAnimationFrame(() => keepAbovePanel(at));
  }
  let shown = [];
  function fill(ps, title) {
    shown = ps.filter((p) => p.page); // photographs of published series: the ones the slideshow has
    panel.querySelector("[data-panel-play]").hidden = !shown.length;
    panelTitle.textContent = title;
    panelTitle.title = ps.every((p) => p.approx) ? t().approxTitle : "";
    panelTitle.dataset.approx = ps.every((p) => p.approx) ? t().approx : "";
    strip.replaceChildren(...ps.map((p, i) => {
      const b = document.createElement("button");
      b.type = "button";
      // The header already says where; under each photo goes the series (or the month for map-only photos),
      // or the place when the header is the series.
      const label = pick(p, "label"), cap = pick(p, "caption") === title ? label : pick(p, "caption") || label;
      b.style.setProperty("--r", (p.w / p.h).toFixed(4));
      b.innerHTML = `<img src="${p.thumb}" width="${p.w}" height="${p.h}" alt="${label}" loading="lazy" decoding="async"><span>${cap}</span>`;
      b.addEventListener("click", () => openLightbox(ps.map((q) => ({ id: q.id, base, sizes: q.sizes, w: q.w, h: q.h, exif: pick(q, "exif"), alt: pick(q, "label"), title: pick(q, "label"), page: q.page })), i));
      return b;
    }));
  }

  // --- Map / Satellite. The road map's look is the map ID's; satellite keeps Google's own labels.
  const typeButtons = [...page.querySelectorAll("[data-map-type]")];
  function setType(type) {
    map.setMapTypeId(type);
    typeButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mapType === type)));
    page.dataset.mapType = type;
    try { localStorage.setItem("mapType", type); } catch {}
  }
  typeButtons.forEach((b) => b.addEventListener("click", () => setType(b.dataset.mapType)));

  mount();

  // Zoom buttons: one level, as one camera move. A wheel or a drag takes over from any move in progress.
  for (const b of page.querySelectorAll("[data-map-zoom]")) b.addEventListener("click", () => flyTo(map.getCenter(), Math.round(map.getZoom()) + Number(b.dataset.mapZoom), 320));
  canvas.addEventListener("wheel", stopFlight, { passive: true });
  panel.querySelector("[data-panel-close]").addEventListener("click", () => openPanel(false));
  // Play: the photographs at this place, in the slideshow (scripts/cinema.js); one alone starts its series there.
  panel.querySelector("[data-panel-play]").addEventListener("click", (e) => {
    if (!shown.length) return;
    const detail = shown.length > 1 ? { ids: shown.map((p) => p.id) } : { photo: shown[0].id };
    document.dispatchEvent(new CustomEvent("cinema:play", { detail: { ...detail, place: true, from: e.currentTarget } }));
  });
  const onKey = (e) => { if (e.key === "Escape" && !document.body.hasAttribute("data-lb-open")) openPanel(false); };
  document.addEventListener("keydown", onKey);
  // The theme switch: the colour scheme is fixed when a map is made, so the map is made again where it was.
  const themeWatch = new MutationObserver(() => {
    const camera = { center: map.getCenter(), zoom: map.getZoom(), type: map.getMapTypeId() };
    stopFlight(); clusterer.setMap(null); mount(camera);
  });
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  instance = { page, off: () => { document.removeEventListener("keydown", onKey); window.removeEventListener("resize", fillHeight); themeWatch.disconnect(); stopFlight(); } };
  if (import.meta.env.DEV) Object.assign(window, { __pmap: () => map, __pmapDebug: { markers, clusterer: () => clusterer } }); // dev only: lets us drive the map from the console
}

document.addEventListener("astro:page-load", init);
document.addEventListener("astro:before-swap", () => { instance?.off?.(); instance = null; });
