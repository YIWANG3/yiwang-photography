#!/usr/bin/env node
// publish: the command-line entry for everything that turns curated photos into the site's inputs.
//   import               read the open AfterFrame catalog's collections (the series) and their originals' EXIF
//   import-onsite        pull the on-site.photos posts + originals into .cache/originals/on-site (real GPS/EXIF)
//   render               originals → site/public/i/<id>/<w>.webp (+ og.jpg for covers) + site/src/data/manifest.json (--mock: placeholders)
//   sync-images          upload the manifest's images the R2 bucket does not have yet (--prune: delete the rest)
//   deploy               sync-images, build the site against the image CDN, push dist/ to Cloudflare Pages
// Credentials and deploy targets come from the root .env (see .env.example); flags override.
import path from "node:path";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { importAfterframe, importReview2026 } from "../src/sources/afterframe.mjs";
import { importOnsite } from "../src/sources/onsite.mjs";
import { render } from "../src/render.mjs";
import { GalleriesConfig } from "../src/manifest.mjs";
import YAML from "yaml";
import { r2Client, syncImages, buildSite, deployPages } from "../src/deploy.mjs";
import { generateVideo } from "../src/video.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const [cmd, ...rest] = process.argv.slice(2);
const flags = {};
for (let i = 0; i < rest.length; i++) {
  const a = rest[i];
  if (!a.startsWith("--")) continue;
  const eq = a.indexOf("=");
  if (eq !== -1) flags[a.slice(2, eq)] = a.slice(eq + 1);
  else if (i + 1 < rest.length && !rest[i + 1].startsWith("--")) flags[a.slice(2)] = rest[++i];
  else flags[a.slice(2)] = true;
}
loadDotenv(path.join(ROOT, ".env"));

const paths = {
  root: ROOT,
  cacheDir: path.join(ROOT, ".cache", "originals"),
  galleries: path.join(ROOT, "content", "galleries.yaml"),
  review2026: path.join(ROOT, "content", "review-2026.yaml"),
  outDir: path.join(ROOT, "site", "public", "i"),
  manifest: path.join(ROOT, "site", "src", "data", "manifest.json"),
};

const env = (key, fallback) => process.env[key] ?? fallback;
const deployTarget = () => ({
  bucket: env("R2_BUCKET", "yiwang-photos"),
  imageBase: env("IMAGE_BASE"),
  project: env("PAGES_PROJECT", "yiwang-photography"),
  branch: flags.branch || env("PAGES_BRANCH", "main"),
  r2: { accountId: env("R2_ACCOUNT_ID"), accessKeyId: env("R2_ACCESS_KEY_ID"), secretAccessKey: env("R2_SECRET_ACCESS_KEY") },
});

try {
  if (cmd === "import") {
    const config = GalleriesConfig.parse(YAML.parse(readFileSync(paths.galleries, "utf8")));
    const port = Number(flags.port || env("AFTERFRAME_MCP_PORT", config.afterframe.port));
    await importAfterframe({ cacheDir: paths.cacheDir, port, config, reviewConfigPath: paths.review2026 });
  } else if (cmd === "import-review") {
    const config = GalleriesConfig.parse(YAML.parse(readFileSync(paths.galleries, "utf8")));
    const port = Number(flags.port || env("AFTERFRAME_MCP_PORT", config.afterframe.port));
    await importReview2026({ cacheDir: paths.cacheDir, port, config, reviewConfigPath: paths.review2026 });
  } else if (cmd === "import-onsite") {
    const serverEnv = flags["server-env"] || env("ONSITE_SERVER_ENV");
    if (!serverEnv) throw new Error("ONSITE_SERVER_ENV (path to the old photo-location-server .env) is not set");
    await importOnsite({ cacheDir: paths.cacheDir, serverEnv });
  } else if (cmd === "render") {
    await render({ ...paths, imageBase: flags["image-base"] || "/i", force: Boolean(flags.force), mock: Boolean(flags.mock) });
  } else if (cmd === "sync-images" || cmd === "deploy") {
    const t = deployTarget();
    if (!flags["skip-images"]) {
      requireEnv(t.r2, ["accountId", "accessKeyId", "secretAccessKey"], "R2_");
      await syncImages({ dir: paths.outDir, manifest: paths.manifest, bucket: t.bucket, client: r2Client(t.r2), dryRun: Boolean(flags["dry-run"]), prune: cmd === "sync-images" && Boolean(flags.prune) });
    }
    if (cmd === "deploy") {
      if (!t.imageBase) throw new Error("IMAGE_BASE is not set (the public URL of the R2 bucket, e.g. https://img.yiwang.photography)");
      await buildSite({ root: ROOT, imageBase: t.imageBase });
      if (!flags["skip-pages"] && !flags["dry-run"]) await deployPages({ root: ROOT, project: t.project, branch: t.branch });
    }
  } else if (cmd === "video") {
    const config = GalleriesConfig.parse(YAML.parse(readFileSync(paths.galleries, "utf8")));
    const port = Number(flags.port || env("AFTERFRAME_MCP_PORT", config.afterframe.port));
    const style = typeof flags.style === "string" ? flags.style : "wrapped";
    await generateVideo({
      root: ROOT,
      dir: typeof flags.dir === "string" ? flags.dir : undefined,
      collection: typeof flags.collection === "string" ? flags.collection : undefined,
      port,
      style,
      out: typeof flags.out === "string" ? flags.out : path.join(ROOT, `2026-${style}.mp4`),
      music: typeof flags.music === "string" ? flags.music : undefined,
      title: typeof flags.title === "string" ? flags.title : undefined,
      subtitle: typeof flags.subtitle === "string" ? flags.subtitle : undefined,
      lang: flags.lang === "en" ? "en" : "zh",
      fps: flags.fps ? Number(flags.fps) : 30,
      max: flags.max ? Number(flags.max) : 0,
      safeGuide: Boolean(flags["safe-guide"]),
    });
  } else {
    console.error("usage: publish <import|import-review|import-onsite|render|video|sync-images|deploy> [--style=wrapped|contact-sheet|color-spectrum|beat-cut|editorial|journey-map] [--dir=PATH] [--collection=NAME] [--out=FILE.mp4] [--music=BGM.mp3] [--lang=zh|en] [--fps=30] [--safe-guide]");
    process.exit(2);
  }
} catch (err) {
  console.error(err.stack || String(err));
  process.exit(1);
}

function loadDotenv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || line.trimStart().startsWith("#")) continue;
    if (!(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
}

function requireEnv(obj, keys, prefix) {
  const missing = keys.filter((k) => !obj[k]);
  if (missing.length) throw new Error(`missing in .env: ${missing.map((k) => prefix + k.replace(/([A-Z])/g, "_$1").toUpperCase()).join(", ")}`);
}
