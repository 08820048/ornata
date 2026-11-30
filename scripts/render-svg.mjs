// Render an SVG to a square PNG: `bun scripts/render-svg.mjs in.svg out.png [size]`.
// Used by generate-icons.sh for the icon master; sharp comes from the site's
// dependencies (the app has no image library of its own).
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(new URL("../site/package.json", import.meta.url));
const sharp = require("sharp");
const [input, output, size = "1024"] = process.argv.slice(2);
if (!input || !output) {
  console.error("usage: bun scripts/render-svg.mjs in.svg out.png [size]");
  process.exit(1);
}
const px = Number(size);
await sharp(readFileSync(input), { density: Math.max(72, (72 * px) / 1024) * 4 })
  .resize(px, px)
  .png()
  .toFile(output);
