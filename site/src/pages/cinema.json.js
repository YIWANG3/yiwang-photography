// What the slideshow plays (scripts/cinema.js): every visible series in the site's order, with just enough per
// photograph to fit it to the screen and caption it. Fetched only when a slideshow starts.
import { galleries, site, exposure, yearOf } from "../lib/data.js";
import { tr, placeOf } from "../i18n/ui.js";

export function GET() {
  const series = galleries.map((g) => ({
    slug: g.slug,
    title: g.title,
    title_zh: tr(g, "title", "zh"),
    place: g.place || null,
    place_zh: tr(g, "place", "zh") || null,
    year: g.year ?? yearOf(g.items),
    tone: g.tone,
    cover: g.cover,
    items: g.items.map((it) => {
      const place = it.place ?? g.place ?? null, placeZh = placeOf(it, g, "zh") ?? tr(g, "place", "zh") ?? null;
      return { id: it.id, w: it.w, h: it.h, sizes: it.sizes, x: exposure(it.exif) || null, p: place, p_zh: placeZh && placeZh !== place ? placeZh : undefined };
    }),
  }));
  return new Response(JSON.stringify({ base: site.image_base, series }), { headers: { "Content-Type": "application/json; charset=utf-8" } });
}
