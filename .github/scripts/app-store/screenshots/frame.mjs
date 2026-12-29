// Puts the simulator's pictures into the App Store screenshots, in both sizes App Store Connect asks for:
//   node frame.mjs <folder with <language>/<screen>.png> <folder for the result>
// The result is what fastlane deliver uploads: <language>/iphone-<size>-<nn>-<screen>.jpg.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../../..");
const { chromium } = createRequire(join(root, "e2e/package.json"))("@playwright/test");
const [raw, out] = process.argv.slice(2).map((p) => resolve(p));
const captions = JSON.parse(readFileSync(join(here, "captions.json"), "utf8"));
const logo = /<path fill="#fff"[^>]* d="([^"]+)"/.exec(readFileSync(join(root, "apps/web/src/app/icon.svg"), "utf8"))[1];

const SCREENS = ["home", "venues", "menu", "cart", "order", "courier", "language"];
const SIZES = { "6.9": [1320, 2868], "6.3": [1206, 2622] };

const page = (caption, picture, width, height) => `<!doctype html><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; }
  html { font-size: ${width / 1320}px; }
  body { width: ${width}px; height: ${height}px; overflow: hidden; background: radial-gradient(120% 60% at 50% 0, #1E90B5, #147A99 45%, #0F5B73); font-family: Inter, sans-serif; color: #fff; text-align: center; }
  .brand { display: flex; justify-content: center; align-items: center; gap: 18rem; padding-top: 88rem; font-size: 52rem; font-weight: 700; }
  .brand svg { width: 62rem; height: 62rem; }
  h1 { height: 300rem; margin-top: 26rem; display: flex; align-items: center; justify-content: center; white-space: pre-line; font-size: 100rem; line-height: 1.16; font-weight: 800; letter-spacing: -2rem; }
  .phone { position: relative; width: 1050rem; margin: 26rem auto 0; padding: 20rem; border-radius: 172rem; background: #0B2E3B; box-shadow: 0 40rem 90rem rgba(0, 0, 0, .35); }
  .phone img { display: block; width: 100%; border-radius: 152rem; }
  .phone i { position: absolute; top: 52rem; left: 50%; width: 290rem; height: 84rem; margin-left: -145rem; border-radius: 42rem; background: #000; }
</style>
<div class="brand"><svg viewBox="0 0 100 100"><path fill="#fff" d="${logo}"/></svg>Shaeen Adolt</div>
<h1>${caption}</h1>
<div class="phone"><img src="data:image/png;base64,${picture}"><i></i></div>`;

const browser = await chromium.launch();
for (const [lang, c] of Object.entries(captions)) {
  mkdirSync(join(out, lang), { recursive: true });
  for (const [i, screen] of SCREENS.entries()) {
    const file = [`${screen}.png`, `${screen}.jpg`].map((f) => join(raw, lang, f)).find(existsSync);
    if (!file) throw new Error(`No picture ${lang}/${screen} in ${raw}`);
    for (const [size, [width, height]] of Object.entries(SIZES)) {
      const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      await p.setContent(page(c[screen], readFileSync(file).toString("base64"), width, height), { waitUntil: "load" });
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: join(out, lang, `iphone-${size}-0${i + 1}-${screen}.jpg`), type: "jpeg", quality: 90 });
      await p.close();
    }
  }
}
await browser.close();
