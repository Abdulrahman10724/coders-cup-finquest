import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const baseUrl = process.env.R2_CAPTURE_URL ?? "http://localhost:3000/dev/round-2/journey";
const outputDir = path.resolve("artifacts/round-two-cinematic");
await mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: "no-preference" });
const page = await context.newPage();

try {
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Board Train A · The Walnut Limited" }).waitFor();
  await page.waitForTimeout(1400);

  const capture = async (name, delay = 350) => {
    await page.waitForTimeout(delay);
    await page.screenshot({ path: path.join(outputDir, `${name}.png`), fullPage: true });
  };

  await capture("1440x900-01-train-a", 900);
  for (const [name, heading, delay] of [
    ["1440x900-02-corridor", "The investigation begins in motion", 1800],
    ["1440x900-03-compartment-c01", "The Borrower Archives", 1500],
    ["1440x900-04-station-1", "The First Petition", 1200],
    ["1440x900-05-train-b", "Board Train B · The Copper Line", 1200],
  ]) {
    await page.getByRole("button", { name: /^Continue/ }).click();
    await page.getByRole("heading", { name: heading }).waitFor();
    await capture(name, delay);
  }

  await page.setViewportSize({ width: 1366, height: 768 });
  await capture("1366x768-train-b", 250);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await capture("1920x1080-train-b", 250);

  const audit = await page.evaluate(() => ({
    viewport: { width: innerWidth, height: innerHeight },
    document: { width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight },
    root: (() => {
      const node = document.querySelector(".r2c-root");
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    })(),
    scene: document.querySelector(".r2c-scene")?.getAttribute("data-asset"),
    images: Array.from(document.images).map((image) => ({
      src: image.currentSrc,
      naturalWidth: image.naturalWidth,
      naturalHeight: image.naturalHeight,
      complete: image.complete,
    })),
    resourceBytes: performance.getEntriesByType("resource")
      .filter((entry) => entry.name.includes("/assets/r2/cinematic/"))
      .reduce((sum, entry) => sum + (entry.transferSize || 0), 0),
  }));
  await writeFile(path.join(outputDir, "runtime-audit.json"), JSON.stringify(audit, null, 2));
  console.log(JSON.stringify(audit, null, 2));
} finally {
  await context.close();
  await browser.close();
}
