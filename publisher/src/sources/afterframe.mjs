// AfterFrame source: every collection inside the publishing folder of the open catalog (afterframe.folder in
// galleries.yaml) is a series, in the sidebar's order, unless galleries.yaml skips it. The members' originals stay where they are on disk; this import reads each file
// once (content hash, oriented size, perceptual hash, EXIF with GPS) and remembers the result by path, size
// and mtime, so later imports only touch new or changed photos. Output: .cache/originals/<slug>/index.json
// in the shared layout (publisher/src/cache.mjs), plus a refreshed on-site match so an old map photo that is
// also a gallery photo is published once.
import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import YAML from "yaml";
import { AfterFrame } from "../afterframe.mjs";
import { RENDER_VERSION } from "../render.mjs";
import { Review2026Config } from "../manifest.mjs";
import { toHex } from "../cache.mjs";
import { describe } from "../exif.mjs";
import { dhash, rematchOnsite } from "./onsite.mjs";

const DECODABLE = /\.(jpe?g|png|tiff?|webp)$/i;
const CONCURRENCY = 3; // the originals are large (100 MP Hasselblad JPEGs) and may sit on a USB drive

export async function importAfterframe({ cacheDir, port, config, reviewConfigPath, log = console.log }) {
  const af = new AfterFrame({ port });
  const info = await af.connect();
  const skip = new Set(config.afterframe?.skip ?? []);
  const skipPattern = config.afterframe?.skip_pattern ? new RegExp(config.afterframe.skip_pattern) : null;
  const overrides = new Map(config.galleries.map((g) => [g.collection, g]));
  const allCols = await af.collections();
  const all = inFolder(allCols, config.afterframe?.folder).filter((c) => c.kind === "manual").sort((a, b) => a.sort_order - b.sort_order);
  const skipped = all.filter((c) => skip.has(c.name) || skipPattern?.test(c.name));
  const collections = all.filter((c) => !skipped.includes(c));
  log(`AfterFrame ${info.version}: ${collections.length} collections to publish${skipped.length ? `, ${skipped.length} skipped (${skipped.map((c) => c.name).join(", ")})` : ""}`);

  const files = new FileCache(path.join(cacheDir, "afterframe-files.json"));
  await files.load();
  const slugs = new Set();
  const galleries = [];
  let read = 0, cached = 0;
  for (const c of collections) {
    const o = overrides.get(c.name);
    let slug = o?.slug ?? slugify(c.name);
    if (slugs.has(slug)) { // two collections with the same name: the later one gets a numbered URL
      let n = 2; while (slugs.has(`${slug}-${n}`)) n++;
      log(`  "${c.name}" is a second collection of that name; published as /${slug}-${n}/ (give it a slug in galleries.yaml to choose)`);
      slug = `${slug}-${n}`;
    }
    slugs.add(slug);
    const members = (await af.members(c.collection_id)).filter((a) => a.asset_type === "image");
    const picks = await af.picks(c.collection_id);
    const items = new Array(members.length);
    const unreadable = [];
    await runPool(members.map((a, i) => async () => {
      const file = a.image_path;
      if (!file || !DECODABLE.test(file)) { unreadable.push(a.stem ?? a.asset_id); return; }
      let rec;
      try { rec = await files.get(file, () => { read++; return inspect(file); }); }
      catch (err) { unreadable.push(`${path.basename(file)} (${err.message})`); return; }
      if (rec.fromCache) cached++;
      items[i] = {
        id: rec.id, path: file, file: path.basename(file), stem: a.stem ?? path.basename(file).replace(/\.[^.]+$/, ""), asset_id: a.asset_id,
        w: rec.w, h: rec.h, dhash: rec.dhash, alt: a.caption && !/\.(jpe?g|png)$/i.test(a.caption) ? a.caption : "",
        // Only the file's own EXIF date: AfterFrame's capture_time falls back to the file's mtime, which for an
        // EXIF-less export is the day it was copied.
        taken: rec.taken, geo: rec.geo, exif: rec.exif,
        pick: picks.has(a.asset_id), // flagged P in AfterFrame: opens the series (render), the first one is the cover
      };
    }), CONCURRENCY);
    const kept = items.filter(Boolean);
    if (unreadable.length) log(`  ${slug}: skipped ${unreadable.length} (${unreadable.slice(0, 3).join(", ")}${unreadable.length > 3 ? ", …" : ""})`);
    if (!kept.length) { log(`  ${slug}: nothing publishable, skipped`); continue; }
    await mkdir(path.join(cacheDir, slug), { recursive: true });
    await writeFile(path.join(cacheDir, slug, "index.json"), JSON.stringify({
      slug, source: "afterframe", collection: c.name, collection_id: c.collection_id, position: galleries.length,
      imported_at: new Date().toISOString(), items: kept,
    }, null, 1));
    galleries.push({ slug, collection: c.name, count: kept.length });
    log(`  ${slug}: ${kept.length} photos, ${kept.filter((it) => it.taken).length} dated, ${kept.filter((it) => it.geo).length} with GPS`);
  }
  await files.save();
  log(`afterframe: ${galleries.length} galleries, ${galleries.reduce((n, g) => n + g.count, 0)} photos (${read} files read, ${cached} from cache)`);

  const matched = await rematchOnsite({ cacheDir, slugs: galleries.map((g) => g.slug), log });
  if (matched != null) log(`on-site: ${matched} map photos are also gallery photos (published once)`);
  await writeFile(path.join(cacheDir, "afterframe.json"), JSON.stringify({ imported_at: new Date().toISOString(), galleries }, null, 1));
  if (reviewConfigPath && existsSync(reviewConfigPath)) {
    await importReview2026({ af, allCols, cacheDir, config, reviewConfigPath, files, log });
    await files.save();
  }
  return galleries;
}

const isCollageAsset = (m) => /collage|拼图/i.test(m.image_path || "") || /collage|拼图/i.test(m.stem || "") || (m.width === 4096 && m.height === 7282);

// Curated 2026 Year in Review: reads the non-collage singles from the configured collection (e.g. "2026回顾"),
// computes summary stats (monthly rhythm, cameras, total shots), and inspects only the curated frames.
export async function importReview2026({ af, allCols, cacheDir, port, config, reviewConfigPath, files, log = console.log }) {
  if (!existsSync(reviewConfigPath)) { log(`review-2026: no config at ${reviewConfigPath}, skipped`); return null; }
  const reviewCfg = Review2026Config.parse(YAML.parse(await readFile(reviewConfigPath, "utf8")));
  const ownAf = !af;
  if (ownAf) { af = new AfterFrame({ port }); await af.connect(); }
  const cols = allCols ?? await af.collections();
  const col = cols.find((c) => c.name === reviewCfg.collection);
  if (!col) throw new Error(`AfterFrame has no collection named "${reviewCfg.collection}" (review-2026.yaml)`);
  const yearCol = reviewCfg.year_collection ? cols.find((c) => c.name === reviewCfg.year_collection) : null;

  const members = (await af.members(col.collection_id)).filter((a) => a.asset_type === "image");
  const singles = members.filter((a) => !isCollageAsset(a));
  const collagesSkipped = members.length - singles.length;

  // Monthly distribution & camera breakdown across all non-collage singles in the review collection.
  const monthCounts = new Map();
  const camCounts = new Map();
  const equip = config.equipment ?? {};
  const mapCamera = (raw) => {
    if (!raw) return "Unknown";
    if (equip[raw]) return equip[raw];
    if (equip[`Hasselblad ${raw}`]) return equip[`Hasselblad ${raw}`];
    if (equip[`DJI ${raw}`]) return equip[`DJI ${raw}`];
    return raw;
  };
  for (const m of singles) {
    const ym = (m.capture_time || "").slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) monthCounts.set(ym, (monthCounts.get(ym) ?? 0) + 1);
    const cam = mapCamera(m.camera);
    camCounts.set(cam, (camCounts.get(cam) ?? 0) + 1);
  }
  const months = Array.from({ length: 12 }, (_, i) => {
    const ym = `${reviewCfg.year}-${String(i + 1).padStart(2, "0")}`;
    return { month: ym, count: monthCounts.get(ym) ?? 0 };
  });
  const activeMonths = months.filter((m) => m.count > 0);
  const peak = [...activeMonths].sort((a, b) => b.count - a.count)[0]?.month ?? null;
  const cameras = [...camCounts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

  // Inspect only the curated stems (hero + chapter photos).
  const wantedStems = new Set([reviewCfg.hero, ...reviewCfg.chapters.flatMap((c) => c.photos.map((p) => p.stem))]);
  const byStem = new Map();
  for (const m of singles) if (!byStem.has(m.stem)) byStem.set(m.stem, m);

  const ownFiles = !files;
  if (ownFiles) {
    await mkdir(cacheDir, { recursive: true });
    files = new FileCache(path.join(cacheDir, "afterframe-files.json"));
    await files.load();
  }

  const curatedList = [...wantedStems].map((stem) => ({ stem, asset: byStem.get(stem) }));
  const missing = curatedList.filter((x) => !x.asset).map((x) => x.stem);
  if (missing.length) log(`  review-2026: warning — stems not found in "${reviewCfg.collection}": ${missing.join(", ")}`);

  const items = [];
  let read = 0, cached = 0;
  await runPool(curatedList.filter((x) => x.asset).map(({ stem, asset }) => async () => {
    const file = asset.image_path;
    if (!file || !DECODABLE.test(file)) return;
    const rec = await files.get(file, () => { read++; return inspect(file); });
    if (rec.fromCache) cached++;
    items.push({
      id: rec.id, path: file, file: path.basename(file), stem, asset_id: asset.asset_id,
      w: rec.w, h: rec.h, dhash: rec.dhash, alt: "",
      taken: rec.taken ?? asset.capture_time ?? null, geo: rec.geo, exif: rec.exif,
    });
  }), CONCURRENCY);

  if (ownFiles) await files.save();

  const stats = {
    total_year_shots: yearCol?.item_count ?? null,
    review_singles: singles.length,
    curated_count: items.length,
    active_months: activeMonths.length,
    peak_month: peak,
    months,
    cameras,
  };
  await mkdir(path.join(cacheDir, "review-2026"), { recursive: true });
  await writeFile(path.join(cacheDir, "review-2026", "index.json"), JSON.stringify({
    slug: "review-2026", source: "afterframe", collection: col.name, collection_id: col.collection_id,
    imported_at: new Date().toISOString(), stats, items,
  }, null, 1));
  log(`review-2026: ${items.length} curated photos imported from "${col.name}" (${singles.length} singles, ${collagesSkipped} collages excluded; ${read} read, ${cached} cached)`);
  return { stats, items };
}

// The collections directly inside the folder named `folder` (all of them when no folder is set). Anything kept
// outside that folder — working sets, smart collections — is never published.
function inFolder(collections, folder) {
  if (!folder) return collections;
  const found = collections.filter((c) => c.name === folder);
  if (found.length !== 1) {
    const top = collections.filter((c) => !c.parent_collection_id).map((c) => c.name);
    throw new Error(found.length
      ? `${found.length} AfterFrame collections are named "${folder}" (afterframe.folder in galleries.yaml); rename all but one`
      : `AfterFrame has no folder named "${folder}" (afterframe.folder in galleries.yaml). Top level: ${top.join(", ")}`);
  }
  return collections.filter((c) => c.parent_collection_id === found[0].collection_id);
}

// Everything render and the matcher need from one original, read once.
async function inspect(file) {
  const buf = await readFile(file);
  const id = createHash("sha1").update(buf).update(`v${RENDER_VERSION}`).digest("hex").slice(0, 12);
  const meta = await sharp(buf, { failOn: "none" }).metadata();
  const swap = meta.orientation && meta.orientation >= 5;
  const [w, h] = swap ? [meta.height, meta.width] : [meta.width, meta.height];
  const [hash, info] = await Promise.all([dhash(buf), describe(file)]);
  return { id, w, h, dhash: toHex(hash), ...info };
}

export const slugify = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// Per-file memo keyed by path + size + mtime, so reruns do not reread 50 MB originals from the drive.
class FileCache {
  constructor(file) { this.file = file; this.map = new Map(); this.dirty = false; }
  async load() { try { this.map = new Map(Object.entries(JSON.parse(await readFile(this.file, "utf8")))); } catch { this.map = new Map(); } }
  async get(file, compute) {
    const st = await stat(file);
    const key = `${file}|${st.size}|${Math.round(st.mtimeMs)}`;
    const hit = this.map.get(key);
    if (hit) return { ...hit, fromCache: true };
    const rec = await compute();
    this.map.set(key, rec);
    this.dirty = true;
    return rec;
  }
  async save() { if (this.dirty) await writeFile(this.file, JSON.stringify(Object.fromEntries(this.map))); }
}

async function runPool(tasks, n) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, tasks.length) }, async () => {
    while (i < tasks.length) { const t = tasks[i++]; await t(); }
  }));
}
