import assert from "node:assert/strict";
const origin = process.argv[2] ?? "http://127.0.0.1:3100";
for (const [route, expectedText] of [["/", "Some secrets"], ["/story", "Some doors protect more than gold."]]) {
  const response = await fetch(new URL(route, origin));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  const body = await response.text();
  assert.ok(body.includes(expectedText), `${route} contains expected server-rendered content`);
  assert.ok(!body.includes("Create Next App"));
  console.log(`PASS ${route} returns rendered content and security headers`);
}
const missing = await fetch(new URL("/not-a-vault", origin));
assert.equal(missing.status, 404);
console.log("PASS missing page returns 404");
const asset = await fetch(new URL("/assets/gringotts-vault.webp", origin));
assert.equal(asset.status, 200);
assert.ok(asset.headers.get("content-type")?.includes("image/webp"));
console.log("PASS local vault artwork is served");
const optimized = await fetch(new URL("/_next/image?url=%2Fassets%2Fgringotts-vault.webp&w=1920&q=75", origin));
assert.equal(optimized.status, 200);
assert.ok(optimized.headers.get("content-type")?.startsWith("image/"));
console.log("PASS Next.js image optimization");
