// Round 2 "Gringotts Cart Line" asset pipeline.
//
//   node scripts/build-r2-assets.mjs           process design/r2-raw -> public/assets/r2
//   node scripts/build-r2-assets.mjs --fetch   download from Figma first (needs FIGMA_TOKEN + FIGMA_FILE_KEY in .env.local)
//
// Painted assets are generated on a flat magenta key (Figma cannot export alpha).
// This script keys the magenta out, matches the scale of the gold-cart and plaque
// series, encodes AVIF + WebP (1x / 2x), builds the plaque sprite, optimises SVGs,
// writes src/features/round-two/assets.generated.ts and enforces the size budget.

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { optimize } from "svgo";

const ROOT = process.cwd();
const MANIFEST_PATH = path.join(ROOT, "design/r2-assets.manifest.json");
const GENERATED_TS = path.join(ROOT, "src/features/round-two/assets.generated.ts");
const manifest = JSON.parse(await readFile(MANIFEST_PATH, "utf8"));
const RAW_DIR = path.join(ROOT, manifest.rawDir);
const OUT_DIR = path.join(ROOT, manifest.outDir);
const PUBLIC_PREFIX = "/" + path.posix.relative("public", manifest.outDir.replaceAll("\\", "/"));
const RAW_SCALE = 2; // raw PNGs are exported from Figma at 2x

// Manifest sizes are the export (2x) size; assets display at half of that.
// Full-bleed backdrops are the exception: they display at their manifest size and ship one variant.
const FULL_BLEED = new Set(["scene/cavern-far", "scene/cavern-near"]);
const AVIF = { quality: 52, effort: 6, chromaSubsampling: "4:4:4" };
const WEBP = { quality: 78, alphaQuality: 88, effort: 6, smartSubsample: true };

const rawName = (figmaName, ext) => `${figmaName.replaceAll("/", "__")}.${ext}`;
const outBase = (figmaName) => figmaName.replaceAll("/", "-");
const isRaster = (a) => a.kind === "painted" || a.kind === "derived";
const kb = (bytes) => (bytes / 1024).toFixed(1).padStart(7) + " KB";

// ---------------------------------------------------------------- Figma fetch
async function fetchFromFigma() {
  const envFile = path.join(ROOT, ".env.local");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const token = process.env.FIGMA_TOKEN;
  const fileKey = process.env.FIGMA_FILE_KEY;
  if (!token || !fileKey) throw new Error("FIGMA_TOKEN and FIGMA_FILE_KEY must be set in .env.local");
  const headers = { "X-Figma-Token": token };
  const api = async (url) => {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, { headers });
      if (res.status === 429 && attempt < 5) {
        const wait = Number(res.headers.get("retry-after")) * 1000 || 2000 * 2 ** attempt;
        console.log(`Figma rate limit, retrying in ${Math.round(wait / 1000)} s…`);
        await new Promise((r) => setTimeout(r, wait));
        continue;
      }
      if (!res.ok) throw new Error(`Figma API ${res.status} for ${url.split("?")[0]}`);
      return res.json();
    }
  };

  const file = await api(`https://api.figma.com/v1/files/${fileKey}?depth=4`);
  const byName = new Map();
  const walk = (node) => {
    if (node.type === "COMPONENT" || node.type === "FRAME") if (!byName.has(node.name)) byName.set(node.name, node.id);
    for (const child of node.children ?? []) walk(child);
  };
  walk(file.document);

  const missing = manifest.assets.filter((a) => !byName.has(a.figma)).map((a) => a.figma);
  if (missing.length) throw new Error(`Missing in Figma: ${missing.join(", ")}`);

  await mkdir(RAW_DIR, { recursive: true });
  const groups = [
    { assets: manifest.assets.filter(isRaster), query: `format=png&scale=${RAW_SCALE}`, ext: "png" },
    { assets: manifest.assets.filter((a) => !isRaster(a)), query: "format=svg&svg_outline_text=true&svg_include_id=false", ext: "svg" },
  ];
  for (const group of groups) for (let start = 0; start < group.assets.length; start += 50) {
    const batch = group.assets.slice(start, start + 50);
    const ids = batch.map((a) => byName.get(a.figma)).join(",");
    const result = await api(`https://api.figma.com/v1/images/${fileKey}?ids=${encodeURIComponent(ids)}&${group.query}`);
    if (result.err) throw new Error(`Figma export failed: ${result.err}`);
    await Promise.all(
      batch.map(async (asset) => {
        const url = result.images[byName.get(asset.figma)];
        if (!url) throw new Error(`No export URL for ${asset.figma}`);
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Download failed for ${asset.figma}: ${res.status}`);
        await writeFile(path.join(RAW_DIR, rawName(asset.figma, group.ext)), Buffer.from(await res.arrayBuffer()));
      }),
    );
  }
  console.log(`Fetched ${manifest.assets.length} assets from Figma file "${file.name}".`);
}

// ---------------------------------------------------------------- chroma key
async function loadRgba(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const magentaness = (r, g, b) => Math.min(r, b) - g;

/** Median colour of strongly-magenta border pixels: the actual key of this image. */
function estimateKey({ data, width, height }) {
  const rs = [], gs = [], bs = [];
  const sample = (x, y) => {
    const i = (y * width + x) * 4;
    if (magentaness(data[i], data[i + 1], data[i + 2]) > 150) { rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]); }
  };
  for (let x = 0; x < width; x += 2) { sample(x, 0); sample(x, height - 1); }
  for (let y = 0; y < height; y += 2) { sample(0, y); sample(width - 1, y); }
  if (rs.length < 20) return null;
  const median = (v) => v.sort((a, b) => a - b)[v.length >> 1];
  return [median(rs), median(gs), median(bs)];
}

/** Soft key: alpha from magenta strength, colour un-mixed from the key, residual spill removed. */
function chromaKey(img) {
  const key = estimateKey(img);
  if (!key) throw new Error("no magenta key found on the image border");
  const [kr, kg, kb_] = key;
  const keyStrength = magentaness(kr, kg, kb_);
  const lo = 28; // at or below: fully opaque subject
  const hi = keyStrength * 0.9; // at or above: fully transparent background
  const { data } = img;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const m = magentaness(r, g, b);
    if (m <= lo) continue;
    // Strength test: how close to the full key colour.
    const tStrength = Math.min(1, (m - lo) / (hi - lo));
    // Hue test: catches the key in shadow (e.g. between wheel spokes), which is dark but purely magenta.
    const peak = Math.max(r, b);
    const tHue = peak > 40 ? Math.max(0, Math.min(1, (m / peak - 0.32) / (0.62 - 0.32))) : 0;
    const t = Math.max(tStrength, tHue);
    const a = 1 - t;
    if (a < 0.04) { data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0; continue; }
    let sr = r, sg = g, sb = b;
    if (tStrength >= tHue) {
      // Un-mix against the bright key: observed = a*subject + (1-a)*key
      sr = (r - (1 - a) * kr) / a; sg = (g - (1 - a) * kg) / a; sb = (b - (1 - a) * kb_) / a;
      sr = Math.max(0, Math.min(255, sr)); sg = Math.max(0, Math.min(255, sg)); sb = Math.max(0, Math.min(255, sb));
    }
    // Despill: an edge pixel may not be more magenta than a neutral grey with a slight warm cast.
    const cap = sg + 24;
    if (Math.min(sr, sb) > cap) { sr = Math.min(sr, cap); sb = Math.min(sb, cap); }
    data[i] = sr; data[i + 1] = sg; data[i + 2] = sb; data[i + 3] = Math.round(data[i + 3] * a);
  }
  return { key, residual: residualKeyFraction(img) };
}

/** Fraction of visible pixels that still look like the key (should be ~0). */
function residualKeyFraction({ data }) {
  let visible = 0, pink = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    visible++;
    if (magentaness(data[i], data[i + 1], data[i + 2]) > 90) pink++;
  }
  return visible ? pink / visible : 0;
}

function alphaBox({ data, width, height }, threshold = 24) {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > threshold) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? null : { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

const toSharp = (img) => sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } });

/** Crop to content, scale by `scale`, and place it on a transparent canvas of the original size. */
async function refit(img, box, scale, place) {
  const w = Math.max(1, Math.round(box.width * scale));
  const h = Math.max(1, Math.round(box.height * scale));
  const piece = await toSharp(img).extract(box).resize(w, h, { kernel: "lanczos3" }).raw().toBuffer();
  let left = Math.round(place.centerX - w / 2);
  let top = place.bottom !== undefined ? Math.round(place.bottom - h) : Math.round(place.centerY - h / 2);
  // Clip the piece to the canvas if the rescale pushes it outside.
  const cropL = Math.max(0, -left), cropT = Math.max(0, -top);
  const visW = Math.min(w - cropL, img.width - Math.max(0, left));
  const visH = Math.min(h - cropT, img.height - Math.max(0, top));
  const input = await sharp(piece, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: cropL, top: cropT, width: visW, height: visH }).raw().toBuffer();
  const { data } = await sharp({ create: { width: img.width, height: img.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input, raw: { width: visW, height: visH, channels: 4 }, left: Math.max(0, left), top: Math.max(0, top) }])
    .raw().toBuffer({ resolveWithObject: true });
  return { data, width: img.width, height: img.height };
}

/** Make a series share one scale: gold carts match vault-100's width, bottom-aligned; plaques match the median diameter, centred. */
async function normaliseSeries(images, notes) {
  const gold = [...images.keys()].filter((n) => n.startsWith("gold/"));
  const ref = images.get("gold/vault-100");
  if (ref) {
    const rb = alphaBox(ref);
    for (const name of gold.filter((n) => n !== "gold/vault-100")) {
      const img = images.get(name), box = alphaBox(img);
      const scale = rb.width / box.width;
      if (Math.abs(scale - 1) < 0.02) continue;
      images.set(name, await refit(img, box, scale, { centerX: rb.left + rb.width / 2, bottom: rb.top + rb.height }));
      notes.push(`${name}: scaled ×${scale.toFixed(3)} to match vault-100 width, bottom-aligned`);
    }
  }
  const plaques = [...images.keys()].filter((n) => n.startsWith("plaque/"));
  if (plaques.length) {
    const boxes = new Map(plaques.map((n) => [n, alphaBox(images.get(n))]));
    const sizes = [...boxes.values()].map((b) => Math.max(b.width, b.height)).sort((a, b) => a - b);
    const target = sizes[sizes.length >> 1];
    for (const name of plaques) {
      const img = images.get(name), box = boxes.get(name);
      const scale = target / Math.max(box.width, box.height);
      if (Math.abs(scale - 1) < 0.03) continue;
      images.set(name, await refit(img, box, scale, { centerX: img.width / 2, centerY: img.height / 2 }));
      notes.push(`${name}: scaled ×${scale.toFixed(3)} to the median plaque size, centred`);
    }
  }
}

/** Left vs right edge difference relative to a typical neighbouring-column difference. ~1 means seamless. */
function seamRatio({ data, width, height }) {
  const colDiff = (xa, xb) => {
    let sum = 0;
    for (let y = 0; y < height; y++) {
      const a = (y * width + xa) * 4, b = (y * width + xb) * 4;
      for (let c = 0; c < 4; c++) sum += Math.abs(data[a + c] - data[b + c]);
    }
    return sum / height;
  };
  let inner = 0, n = 0;
  for (let x = 8; x < width - 8; x += 16) { inner += colDiff(x, x + 1); n++; }
  return colDiff(width - 1, 0) / Math.max(1, inner / n);
}

// ---------------------------------------------------------------- encoding
const written = [];
const hash = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 8);

async function emit(base, ext, buffer) {
  const file = `${base}.${hash(buffer)}.${ext}`;
  await writeFile(path.join(OUT_DIR, file), buffer);
  written.push({ file, bytes: buffer.length });
  return { url: `${PUBLIC_PREFIX}/${file}`, bytes: buffer.length };
}

/** variants: [{ w, h, suffix }] */
async function encodeRaster(img, base, variants, alpha) {
  const flat = (s) => (alpha ? s : s.flatten({ background: "#000" }).removeAlpha());
  const out = {};
  for (const { w, h, suffix } of variants) {
    const at = () => flat(toSharp(img).resize(w, h, { kernel: "lanczos3", fit: "fill" }));
    out[`avif${suffix}`] = await emit(`${base}${suffix}`, "avif", await at().avif(AVIF).toBuffer());
    out[`webp${suffix}`] = await emit(`${base}${suffix}`, "webp", await at().webp(WEBP).toBuffer());
  }
  return out;
}

async function placeholder(img, alpha) {
  let s = toSharp(img).resize(16, null, { kernel: "cubic" }).blur(0.6);
  if (!alpha) s = s.flatten({ background: "#000" }).removeAlpha();
  const buf = await s.webp({ quality: 40, alphaQuality: 40 }).toBuffer();
  return `data:image/webp;base64,${buf.toString("base64")}`;
}

function optimiseSvg(source, name) {
  if (/<image[\s>]/i.test(source)) throw new Error(`${name}: SVG contains an embedded raster <image>`);
  const { data } = optimize(source, {
    multipass: true,
    floatPrecision: 2,
    plugins: [{ name: "preset-default", params: { overrides: { cleanupIds: { minify: true } } } }, "removeDimensions"],
  });
  const viewBox = /viewBox="([^"]+)"/.exec(data)?.[1];
  if (!viewBox) throw new Error(`${name}: optimised SVG lost its viewBox`);
  const [, , w, h] = viewBox.split(/[\s,]+/).map(Number);
  return { svg: data, w, h };
}

// ---------------------------------------------------------------- main
if (process.argv.includes("--fetch")) await fetchFromFigma();

const missingRaw = manifest.assets.filter((a) => !existsSync(path.join(RAW_DIR, rawName(a.figma, isRaster(a) ? "png" : "svg"))));
if (missingRaw.length) throw new Error(`Raw files missing (run with --fetch): ${missingRaw.map((a) => a.figma).join(", ")}`);

if (existsSync(OUT_DIR)) for (const f of await readdir(OUT_DIR)) await rm(path.join(OUT_DIR, f));
await mkdir(OUT_DIR, { recursive: true });

const notes = [];
const warnings = [];
const images = new Map();

for (const asset of manifest.assets.filter(isRaster)) {
  const img = await loadRgba(path.join(RAW_DIR, rawName(asset.figma, "png")));
  if (img.width !== asset.w * RAW_SCALE || img.height !== asset.h * RAW_SCALE) {
    warnings.push(`${asset.figma}: raw is ${img.width}×${img.height}, expected ${asset.w * RAW_SCALE}×${asset.h * RAW_SCALE}`);
  }
  if (asset.alpha) {
    const { key, residual } = chromaKey(img);
    notes.push(`${asset.figma}: keyed #${key.map((v) => v.toString(16).padStart(2, "0")).join("")}`);
    if (residual > 0.01) warnings.push(`${asset.figma}: ${(residual * 100).toFixed(1)}% of visible pixels still look magenta`);
  }
  images.set(asset.figma, img);
}

/**
 * Build a gold level locally: the `base` cart (gold level with the rim) plus the `heap` cart's coins
 * above that level, squashed vertically by `heapScale`. Used when the painted frame does not match the series.
 */
async function deriveGoldLevel(spec) {
  const base = images.get(spec.base), heap = images.get(spec.heap);
  const W = base.width;
  const backRim = alphaBox(base).top; // top of the base cart (its back rim)
  const heapTop = alphaBox(heap).top;
  // Front rim: the first row from which both carts are pixel-identical all the way down.
  const rowDiff = (y) => {
    let s = 0;
    for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; for (let c = 0; c < 4; c++) s += Math.abs(base.data[i + c] - heap.data[i + c]); }
    return s / W;
  };
  let frontRim = base.height - 1;
  while (frontRim > backRim && rowDiff(frontRim - 1) < 12) frontRim--;
  // Squash the heap's whole gold region (top of heap → front rim) into (lowered top → front rim).
  const srcH = frontRim - heapTop;
  const outH = Math.round(frontRim - backRim + (backRim - heapTop) * spec.heapScale);
  const strip = await toSharp(heap).extract({ left: 0, top: heapTop, width: W, height: srcH })
    .resize(W, outH, { fit: "fill", kernel: "lanczos3" }).raw().toBuffer();
  const top = frontRim - outH;
  const { data } = await toSharp(base)
    .composite([{ input: strip, raw: { width: W, height: outH, channels: 4 }, left: 0, top }])
    .raw().toBuffer({ resolveWithObject: true });
  notes.push(`${spec.base}→derive: back rim y=${backRim}, front rim y=${frontRim}, heap top y=${heapTop}, squash ×${(outH / srcH).toFixed(2)}`);
  return { data, width: base.width, height: base.height };
}

for (const asset of manifest.assets.filter((a) => a.derive)) {
  images.set(asset.figma, await deriveGoldLevel(asset.derive));
  notes.push(`${asset.figma}: derived locally from ${asset.derive.base} + ${asset.derive.heap} heap ×${asset.derive.heapScale}`);
}

await normaliseSeries(images, notes);

const rail = images.get("scene/rail-tile");
if (rail) {
  const ratio = seamRatio(rail);
  (ratio > 3 ? warnings : notes).push(`scene/rail-tile: seam ratio ${ratio.toFixed(2)} (≈1 is seamless, >3 likely visible)`);
}

const entries = {};
const sizeRows = [];

for (const asset of manifest.assets.filter((a) => isRaster(a) && !a.sprite)) {
  const img = images.get(asset.figma);
  const fullBleed = FULL_BLEED.has(asset.figma);
  const w = fullBleed ? asset.w : asset.w / 2, h = fullBleed ? asset.h : asset.h / 2;
  const variants = fullBleed
    ? [{ w: asset.w, h: asset.h, suffix: "" }]
    : [{ w, h, suffix: "" }, { w: asset.w, h: asset.h, suffix: "@2x" }];
  const files = await encodeRaster(img, outBase(asset.figma), variants, asset.alpha);
  const entry = { kind: "raster", w, h, alpha: asset.alpha };
  for (const [k, v] of Object.entries(files)) entry[k] = v.url;
  entry.placeholder = await placeholder(img, asset.alpha);
  entries[asset.figma] = entry;
  // maxKB applies to the export-size file (the densest variant).
  const checked = (files["webp@2x"] ?? files.webp).bytes;
  if (asset.maxKB && checked > asset.maxKB * 1024) warnings.push(`${asset.figma}: WebP ${kb(checked).trim()} exceeds maxKB ${asset.maxKB}`);
  sizeRows.push({ name: asset.figma, files });
}

// Plaque sprite: one horizontal strip, cells in manifest order.
const plaqueAssets = manifest.assets.filter((a) => a.figma.startsWith("plaque/"));
let plaqueSprite = null;
if (plaqueAssets.length) {
  const cell = plaqueAssets[0].w / 2; // display cell; the @2x strip uses the export size
  const strip = async (scale) => {
    const size = cell * scale;
    const composites = await Promise.all(plaqueAssets.map(async (a, i) => ({
      input: await toSharp(images.get(a.figma)).resize(size, size, { kernel: "lanczos3" }).png().toBuffer(),
      left: i * size, top: 0,
    })));
    return sharp({ create: { width: size * plaqueAssets.length, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(composites).png().toBuffer();
  };
  const files = {};
  for (const scale of [1, 2]) {
    const suffix = scale === 1 ? "" : "@2x";
    const png = await strip(scale);
    files[`avif${suffix}`] = await emit(`plaques${suffix}`, "avif", await sharp(png).avif(AVIF).toBuffer());
    files[`webp${suffix}`] = await emit(`plaques${suffix}`, "webp", await sharp(png).webp(WEBP).toBuffer());
  }
  plaqueSprite = { cell, count: plaqueAssets.length, index: Object.fromEntries(plaqueAssets.map((a, i) => [a.figma.slice("plaque/".length), i])) };
  for (const [k, v] of Object.entries(files)) plaqueSprite[k] = v.url;
  sizeRows.push({ name: "plaque sprite", files });
}

for (const asset of manifest.assets.filter((a) => !isRaster(a))) {
  const source = await readFile(path.join(RAW_DIR, rawName(asset.figma, "svg")), "utf8");
  const { svg, w, h } = optimiseSvg(source, asset.figma);
  if (asset.w && (w !== asset.w || h !== asset.h)) warnings.push(`${asset.figma}: SVG is ${w}×${h}, expected ${asset.w}×${asset.h}`);
  const file = await emit(outBase(asset.figma), "svg", Buffer.from(svg));
  entries[asset.figma] = { kind: "svg", w, h, src: file.url };
  if (asset.maxKB && file.bytes > asset.maxKB * 1024) warnings.push(`${asset.figma}: ${kb(file.bytes).trim()} exceeds maxKB ${asset.maxKB}`);
  sizeRows.push({ name: asset.figma, files: { svg: file } });
}

// ---------------------------------------------------------------- budget
// Budget = what a browser actually downloads for the whole page.
// Worst case: a browser without AVIF on a 2x screen (WebP, densest variant). Typical: AVIF on a 2x screen.
const pick = (files, fmt) => files[`${fmt}@2x`] ?? files[fmt] ?? files.svg;
const total = (fmt) => sizeRows.reduce((sum, row) => sum + pick(row.files, fmt).bytes, 0);
const worst = total("webp");
const typical = total("avif");
const budget = manifest.budgetKB * 1024;

console.log("\nAsset                         1x avif   1x webp   2x avif   2x webp");
for (const row of sizeRows) {
  const f = row.files;
  const col = (k) => (f[k] ? kb(f[k].bytes) : "        -  ");
  console.log(row.name.padEnd(28), f.svg ? `${kb(f.svg.bytes)} (svg)` : `${col("avif")} ${col("webp")} ${col("avif@2x")} ${col("webp@2x")}`);
}
console.log(`\nPage payload — AVIF (typical): ${kb(typical).trim()} · WebP (worst case): ${kb(worst).trim()} · budget ${manifest.budgetKB} KB`);
console.log(`Files written: ${written.length} → ${manifest.outDir}`);
if (notes.length) console.log("\nNotes:\n  " + notes.join("\n  "));
if (warnings.length) console.log("\nWarnings:\n  " + warnings.join("\n  "));

// ---------------------------------------------------------------- generated module
const ts = `// AUTO-GENERATED by scripts/build-r2-assets.mjs from design/r2-assets.manifest.json.
// Do not edit by hand — re-run \`npm run assets:r2\`.

export type R2RasterAsset = {
  readonly kind: "raster";
  readonly w: number;
  readonly h: number;
  readonly alpha: boolean;
  readonly avif: string;
  readonly webp: string;
  readonly "avif@2x"?: string;
  readonly "webp@2x"?: string;
  readonly placeholder?: string;
};

export type R2SvgAsset = {
  readonly kind: "svg";
  readonly w: number;
  readonly h: number;
  readonly src: string;
};

export const R2_ASSETS = ${JSON.stringify(entries, null, 2)} as const satisfies Record<string, R2RasterAsset | R2SvgAsset>;

export type R2AssetName = keyof typeof R2_ASSETS;

export const R2_PLAQUE_SPRITE = ${JSON.stringify(plaqueSprite, null, 2)} as const;

export type R2PlaqueName = keyof typeof R2_PLAQUE_SPRITE.index;

/** Bytes downloaded for the full page (AVIF at the densest variant). */
export const R2_PAYLOAD_BYTES = ${typical};
`;
await writeFile(GENERATED_TS, ts);
console.log(`\nWrote ${path.relative(ROOT, GENERATED_TS)}`);

if (worst > budget) {
  console.error(`\nBUDGET EXCEEDED: worst-case payload ${kb(worst).trim()} > ${manifest.budgetKB} KB`);
  process.exitCode = 1;
}
