// Downloads the food photos from the old chickanos.co.za site and links them to items in src/data/menu.json.
// Run from the chickanos folder:  node scripts/fetch-menu-images.mjs
import { mkdir, writeFile, readFile, copyFile } from "node:fs/promises";

const SITE = "https://chickanos.co.za";
const OUT = "public/images/menu";
const MENU = "src/data/menu.json";
const REPORT = "scripts/menu-images-report.txt";

const clean = (s) =>
  String(s)
    .toLowerCase()
    .replace(/&#8217;|&#038;|&amp;/g, " ")
    .replace(/hawaian|hawain/g, "hawaiian")
    .replace(/clasic/g, "classic")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const tokens = (s) => new Set(clean(s).split(" ").filter(Boolean));
const score = (a, b) => {
  const A = tokens(a), B = tokens(b);
  let i = 0;
  for (const t of A) if (B.has(t)) i++;
  return i / (A.size + B.size - i || 1);
};

async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status + " " + url);
  return r.json();
}

async function listImages() {
  const out = [];
  try {
    // WooCommerce store API: product name + photo together
    for (let p = 1; p < 20; p++) {
      const a = await getJson(`${SITE}/wp-json/wc/store/v1/products?per_page=100&page=${p}`);
      for (const x of a) if (x.images?.[0]?.src) out.push({ name: x.name, src: x.images[0].src });
      if (a.length < 100) break;
    }
    if (out.length) return out;
  } catch (e) {
    console.log("Store API not available:", e.message);
  }
  console.log("Falling back to the media library (names come from file titles, matching will be weaker)...");
  for (let p = 1; p < 50; p++) {
    let a;
    try {
      a = await getJson(`${SITE}/wp-json/wp/v2/media?per_page=100&page=${p}&media_type=image`);
    } catch {
      break;
    }
    for (const x of a) out.push({ name: x.title?.rendered || x.slug, src: x.source_url });
    if (a.length < 100) break;
  }
  return out;
}

const found = await listImages();
console.log(`Found ${found.length} images on the old site.`);
if (!found.length) {
  console.log("Nothing to download. The old site may block this; ask the owners for the original photos instead.");
  process.exit(0);
}

await mkdir(OUT, { recursive: true });
const saved = new Map(); // file -> product name
for (const p of found) {
  const ext = (new URL(p.src).pathname.match(/\.(jpe?g|png|webp)$/i) || [, "jpg"])[1].toLowerCase();
  const file = `${clean(p.name).replace(/ /g, "-") || "item-" + saved.size}.${ext}`;
  if (saved.has(file)) continue;
  try {
    const r = await fetch(p.src);
    if (!r.ok) throw new Error(r.status);
    await writeFile(`${OUT}/${file}`, Buffer.from(await r.arrayBuffer()));
    saved.set(file, p.name);
  } catch (e) {
    console.log("Skipped", p.src, e.message);
  }
}
console.log(`Downloaded ${saved.size} photos to ${OUT}`);

// Link photos to menu items by name similarity. Nothing is changed unless the match is decent.
const menu = JSON.parse(await readFile(MENU, "utf8"));
await copyFile(MENU, MENU + ".bak");
const list = [...saved].map(([file, name]) => ({ file, name }));
const lines = [];
const unmatched = [];
let hits = 0;
for (const it of menu.items) {
  if (it.image) continue;
  let best = null, bs = 0;
  for (const f of list) {
    const s = score(it.name, f.name);
    if (s > bs) (bs = s), (best = f);
  }
  if (best && bs >= 0.5) {
    it.image = `/images/menu/${best.file.replace(/\.\w+$/, ".webp")}`; // .webp is created by `npm run images`
    lines.push(`${it.name}  <-  ${best.name}  (${bs.toFixed(2)})`);
    hits++;
  } else unmatched.push(it.name);
}
await writeFile(MENU, JSON.stringify(menu, null, 1) + "\n");
await writeFile(
  REPORT,
  `MATCHED (${hits})\n${lines.join("\n")}\n\nNO PHOTO FOUND (${unmatched.length})\n${unmatched.join("\n")}\n`
);
console.log(`Linked ${hits} menu items to photos. ${unmatched.length} have no match.`);
console.log(`Review ${REPORT} (a backup of the old menu.json is ${MENU}.bak)`);
