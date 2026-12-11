// video: deterministic HTML/CSS motion-graphics renderer via Chrome Headless CDP → ffmpeg H.264 MP4.
// Supports 6 distinct 9:16 (1080×1920) templates via --style:
//   wrapped | contact-sheet | color-spectrum | beat-cut | editorial | journey-map
import { readdir, readFile, writeFile, mkdir, rm, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import YAML from "yaml";
import { AfterFrame } from "./afterframe.mjs";
import { describe } from "./exif.mjs";
import { GalleriesConfig } from "./manifest.mjs";
import { STYLES, buildTemplateHtml } from "./video-templates.mjs";

const W = 1080;
const H = 1920;
const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const DECODABLE = /\.(jpe?g|png|webp|tiff?)$/i;
const isCollageName = (s) => /collage|拼图/i.test(s || "");

export async function generateVideo({
  root,
  dir,
  collection,
  port = 41706,
  style = "wrapped",
  out,
  music,
  title,
  subtitle,
  lang = "zh",
  fps = 30,
  max = 0,
  safeGuide = false,
  log = console.log,
}) {
  if (!existsSync(CHROME_PATH)) throw new Error(`Google Chrome not found at ${CHROME_PATH}`);
  if (!STYLES.includes(style)) throw new Error(`Unknown --style "${style}". Available: ${STYLES.join(", ")}`);

  const galleriesCfg = GalleriesConfig.parse(YAML.parse(await readFile(path.join(root, "content", "galleries.yaml"), "utf8")));
  const equip = galleriesCfg.equipment ?? {};
  const mapCamera = (raw) => {
    if (!raw) return "";
    return equip[raw] || equip[`Hasselblad ${raw}`] || equip[`DJI ${raw}`] || raw;
  };

  const payload = await loadSource({ root, dir, collection, port, lang, max, mapCamera });
  if (title) payload.title = title;
  if (subtitle) payload.subtitle = subtitle;
  payload.lang = lang;
  payload.safeGuide = safeGuide;

  const outPath = path.resolve(out || path.join(root, `2026-${style}.mp4`));
  await mkdir(path.dirname(outPath), { recursive: true });

  const tmpDir = path.join(os.tmpdir(), `yiwang-motion-${style}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const imgDir = path.join(tmpDir, "img");
  const chromeProfile = path.join(tmpDir, "chrome");
  await mkdir(imgDir, { recursive: true });
  await mkdir(chromeProfile, { recursive: true });

  let server = null;
  let chrome = null;

  try {
    log(`video [${style}]: preparing ${payload.photos.length} textures...`);
    for (let i = 0; i < payload.photos.length; i++) {
      const p = payload.photos[i];
      const name = `p_${String(i).padStart(3, "0")}.jpg`;
      await sharp(p.file, { failOn: "none" })
        .rotate()
        .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 88 })
        .toFile(path.join(imgDir, name));
      p.url = `/img/${name}`;
    }

    const html = buildTemplateHtml(style, payload);
    await writeFile(path.join(tmpDir, "index.html"), html, "utf8");

    server = http.createServer(async (req, res) => {
      try {
        const u = (req.url || "/").split("?")[0];
        if (u === "/" || u === "/index.html") {
          res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
          res.end(html);
          return;
        }
        if (u.startsWith("/img/")) {
          const f = path.join(imgDir, path.basename(u));
          if (existsSync(f)) {
            res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "public, max-age=3600" });
            res.end(await readFile(f));
            return;
          }
        }
        res.writeHead(404);
        res.end("not found");
      } catch {
        res.writeHead(500);
        res.end("error");
      }
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const httpPort = server.address().port;

    chrome = spawn(CHROME_PATH, [
      "--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars", "--mute-audio",
      "--remote-debugging-port=0", `--user-data-dir=${chromeProfile}`, `--window-size=${W},${H}`, "about:blank",
    ], { stdio: ["ignore", "pipe", "pipe"] });

    const browserWs = await new Promise((resolve, reject) => {
      let err = "";
      const timer = setTimeout(() => reject(new Error(`Chrome launch timeout: ${err.slice(-300)}`)), 12000);
      chrome.stderr.on("data", (d) => {
        err += d.toString();
        const m = err.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m) { clearTimeout(timer); resolve(m[1]); }
      });
      chrome.on("exit", (c) => { clearTimeout(timer); reject(new Error(`Chrome exited ${c}: ${err.slice(-300)}`)); });
    });

    const cdp = await connectCdp(browserWs);
    const { targetId } = await cdp.send("Target.createTarget", { url: `http://127.0.0.1:${httpPort}/` });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false }, sessionId);
    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${httpPort}/` }, sessionId);

    for (let k = 0; k < 200; k++) {
      const r = await cdp.send("Runtime.evaluate", { expression: "Boolean(window.__ready)", returnByValue: true }, sessionId);
      if (r.result?.value) break;
      await new Promise((r) => setTimeout(r, 50));
    }

    const durRes = await cdp.send("Runtime.evaluate", { expression: "window.__TOTAL_DURATION", returnByValue: true }, sessionId);
    const totalDuration = Number(durRes.result?.value || 32);
    const totalFrames = Math.round(totalDuration * fps);
    log(`video [${style}]: rendering ${totalFrames} frames (${totalDuration.toFixed(1)}s @ ${fps}fps)...`);

    const hasMusic = Boolean(music && existsSync(music));
    const ffArgs = [
      "-y", "-v", "error",
      "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", String(fps), "-i", "-",
    ];
    if (hasMusic) {
      ffArgs.push("-stream_loop", "-1", "-i", path.resolve(music));
      const fadeOut = Math.max(0, totalDuration - 2.0).toFixed(2);
      ffArgs.push(
        "-filter_complex", `[0:v]format=yuv420p[vout];[1:a]atrim=0:${totalDuration.toFixed(2)},afade=t=in:st=0:d=1.0,afade=t=out:st=${fadeOut}:d=2.0[aout]`,
        "-map", "[vout]", "-map", "[aout]", "-c:a", "aac", "-b:a", "192k",
      );
    } else {
      ffArgs.push("-vf", "format=yuv420p", "-an");
    }
    ffArgs.push("-c:v", "libx264", "-preset", "medium", "-crf", "18", "-movflags", "+faststart", outPath);

    const ff = spawn("ffmpeg", ffArgs, { stdio: ["pipe", "ignore", "pipe"] });
    let ffErr = "";
    ff.stderr.on("data", (d) => { ffErr += d.toString(); });
    const ffDone = new Promise((resolve, reject) => {
      ff.on("error", reject);
      ff.on("exit", (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg exited ${c}: ${ffErr.slice(-400)}`))));
    });

    const t0 = Date.now();
    for (let f = 0; f < totalFrames; f++) {
      const t = f / fps;
      await cdp.send("Runtime.evaluate", { expression: `window.__seek(${t.toFixed(4)})` }, sessionId);
      const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 92 }, sessionId);
      const buf = Buffer.from(data, "base64");
      if (!ff.stdin.write(buf)) await new Promise((resolve) => ff.stdin.once("drain", resolve));
      if ((f + 1) % 240 === 0 || f === totalFrames - 1) {
        const pct = Math.round(((f + 1) / totalFrames) * 100);
        log(`  [${style}] ${pct}% (${f + 1}/${totalFrames}, ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
      }
    }
    ff.stdin.end();
    await ffDone;
    cdp.close();

    const sizeMB = ((await stat(outPath)).size / 1e6).toFixed(1);
    log(`video [${style}]: done → ${outPath} (${W}×${H}, ${totalDuration.toFixed(1)}s, ${sizeMB} MB)`);
    return { outPath, style, width: W, height: H, duration: totalDuration, count: payload.photos.length };
  } finally {
    if (chrome) {
      chrome.kill("SIGKILL");
      await new Promise((r) => chrome.once("exit", r)).catch(() => {});
    }
    if (server) server.close();
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function loadSource({ root, dir, collection, port, lang, max, mapCamera }) {
  if (!dir && !collection) {
    const manifestPath = path.join(root, "site", "src", "data", "manifest.json");
    if (!existsSync(manifestPath)) throw new Error("site/src/data/manifest.json not found — run `npm run import:review && npm run render` first, or pass --dir.");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    const rev = manifest.review2026;
    if (!rev) throw new Error("manifest.json has no review2026.");
    const pickFile = (item) => {
      const w = item.sizes.find((s) => s >= 1200) ?? item.sizes.at(-1);
      return path.join(root, "site", "public", "i", item.id, `${w}.webp`);
    };
    const photos = [];
    const chapters = [];
    for (const ch of rev.chapters) {
      const start = photos.length;
      for (const it of ch.items) {
        photos.push({
          file: pickFile(it), w: it.w, h: it.h, tint: it.tint || "#c96a3b",
          place: lang === "zh" ? (it.zh_place || it.place || "") : (it.place || ""),
          caption: lang === "zh" ? (it.zh_caption || it.caption || "") : (it.caption || ""),
          exif: formatExif(it.exif, mapCamera),
          chapter: lang === "zh" ? (ch.zh?.title || ch.title) : ch.title,
        });
      }
      chapters.push({
        id: ch.id, numeral: ch.numeral,
        months: lang === "zh" ? (ch.zh?.months || ch.months) : ch.months,
        title: lang === "zh" ? (ch.zh?.title || ch.title) : ch.title,
        subtitle: lang === "zh" ? (ch.zh?.subtitle || ch.subtitle) : ch.subtitle,
        start, end: photos.length,
      });
    }
    return {
      year: String(rev.year),
      title: lang === "zh" ? (rev.zh?.title || rev.title) : rev.title,
      subtitle: lang === "zh" ? (rev.zh?.subtitle || rev.subtitle) : rev.subtitle,
      stats: rev.stats, chapters,
      photos: max > 0 ? photos.slice(0, max) : photos,
    };
  }

  let rawList = [];
  let srcTitle = "";
  if (dir) {
    const abs = path.resolve(dir);
    srcTitle = path.basename(abs);
    const files = (await readdir(abs)).filter((f) => DECODABLE.test(f) && !isCollageName(f)).sort();
    for (const f of files) {
      const full = path.join(abs, f);
      if (!(await stat(full)).isFile()) continue;
      const info = await describe(full).catch(() => ({ exif: null, taken: null }));
      const meta = await sharp(full, { failOn: "none" }).metadata().catch(() => ({ width: 1600, height: 1200 }));
      rawList.push({ file: full, w: meta.width || 1600, h: meta.height || 1200, exifObj: info.exif, taken: info.taken, place: "", caption: "" });
    }
  } else {
    const af = new AfterFrame({ port });
    await af.connect();
    const cols = await af.collections();
    const col = cols.find((c) => c.name === collection);
    if (!col) throw new Error(`AfterFrame has no collection named "${collection}"`);
    srcTitle = col.name;
    const members = (await af.members(col.collection_id)).filter(
      (a) => a.asset_type === "image" && a.image_path && DECODABLE.test(a.image_path) && !isCollageName(a.image_path) && !isCollageName(a.stem) && !(a.width === 4096 && a.height === 7282)
    );
    for (const m of members) {
      if (!existsSync(m.image_path)) continue;
      const info = await describe(m.image_path).catch(() => ({ exif: null, taken: m.capture_time }));
      rawList.push({
        file: m.image_path, w: m.width || 1600, h: m.height || 1200,
        exifObj: info.exif ?? (m.camera ? { camera: m.camera, focal: m.focal_length, aperture: m.aperture, iso: m.iso, taken: (m.capture_time || "").slice(0, 7) } : null),
        taken: info.taken ?? m.capture_time ?? null, place: "", caption: "",
      });
    }
  }

  if (rawList.some((p) => p.taken)) rawList.sort((a, b) => (a.taken || "9").localeCompare(b.taken || "9"));
  const totalCount = rawList.length;
  const monthMap = new Map(), camMap = new Map();
  let year = "2026";
  for (const p of rawList) {
    const ym = (p.taken || p.exifObj?.taken || "").slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) { year = ym.slice(0, 4); monthMap.set(ym, (monthMap.get(ym) || 0) + 1); }
    const cam = mapCamera(p.exifObj?.camera);
    if (cam) camMap.set(cam, (camMap.get(cam) || 0) + 1);
  }
  const months = Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, "0")}`, count: monthMap.get(`${year}-${String(i + 1).padStart(2, "0")}`) || 0 }));
  const active = months.filter((m) => m.count > 0);
  const peak = [...active].sort((a, b) => b.count - a.count)[0]?.month ?? null;
  const cameras = [...camMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

  const cap = max > 0 ? max : 25;
  if (rawList.length > cap) {
    const step = rawList.length / cap;
    rawList = Array.from({ length: cap }, (_, i) => rawList[Math.min(rawList.length - 1, Math.floor(i * step))]);
  }
  const photos = rawList.map((p) => ({
    file: p.file, w: p.w, h: p.h, tint: "#c96a3b",
    place: p.place, caption: p.caption, exif: formatExif(p.exifObj, mapCamera), chapter: srcTitle,
  }));
  return {
    year, title: srcTitle,
    subtitle: lang === "zh" ? "去一些地方，拍一些照。" : "Go places. Take photographs.",
    stats: { total_year_shots: totalCount, review_singles: totalCount, curated_count: photos.length, active_months: active.length || 1, peak_month: peak, months, cameras },
    chapters: [], photos,
  };
}

async function connectCdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", () => reject(new Error("CDP WebSocket error")), { once: true });
  });
  let seq = 1;
  const pending = new Map();
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  });
  return {
    send(method, params = {}, sessionId) {
      const id = seq++;
      const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
      ws.send(JSON.stringify(payload));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    close() { try { ws.close(); } catch {} },
  };
}

function formatExif(exif, mapCamera) {
  if (!exif) return "";
  const parts = [];
  if (exif.camera) parts.push(mapCamera(exif.camera));
  if (exif.focal) parts.push(`${exif.focal}mm`);
  if (exif.aperture) parts.push(`ƒ/${exif.aperture}`);
  if (exif.shutter) parts.push(`${exif.shutter}s`.replace('"s', '"'));
  if (exif.iso) parts.push(`ISO ${exif.iso}`);
  if (exif.taken) parts.push(exif.taken);
  return parts.join(" · ");
}
