import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const source = process.argv[2];
if (!source) throw new Error("Usage: node scripts/optimize-vault.mjs <original-image-path>");
await mkdir("public/assets", { recursive: true });
const result = await sharp(source).webp({ quality: 84 }).toFile("public/assets/gringotts-vault.webp");
console.log(`Optimized vault: ${result.width} × ${result.height}, ${result.size} bytes`);
