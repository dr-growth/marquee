// Renders the home-screen icons into pwa/ from HTML set in Geist Mono.
//   node scripts/icons.mjs
// Needs the same Chromium as scripts/audit.mjs (CHROME_PATH or the
// ms-playwright cache).

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = dirname(fileURLToPath(import.meta.url));
// Inlined: a page made with setContent cannot load a file:// font.
const font = `data:font/woff2;base64,${readFileSync(join(here, "../src/assets/fonts/GeistMono-Variable.woff2")).toString("base64")}`;
const out = join(here, "../pwa");

// A five-letter crop in the style of the board, lit to read IT IS HALF, one minute dot on.
const ROWS = ["ITGIS", "KHALF", "PASTK", "SEVEN", "RQUAR"];
const LIT = new Set(["0:0", "0:1", "0:3", "0:4", "1:1", "1:2", "1:3", "1:4"]);

const cells = ROWS.flatMap((row, r) =>
  [...row].map((char, c) => `<span class="${LIT.has(`${r}:${c}`) ? "on" : ""}">${char}</span>`),
).join("");

const html = `<!doctype html><html><head><style>
@font-face { font-family: G; src: url(${font}) format("woff2"); font-weight: 100 900; }
html, body { margin: 0; width: 512px; height: 512px; background: #000; }
.icon { position: relative; width: 512px; height: 512px;
  background: radial-gradient(circle at 50% 50%, #121213 0%, #050506 55%, #000 100%); }
.grid { position: absolute; left: 112px; top: 112px; width: 288px; height: 288px;
  display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); grid-template-rows: repeat(5, minmax(0, 1fr));
  font: 700 46px/1 G; color: rgba(255,255,255,0.09); }
.grid span { display: flex; align-items: center; justify-content: center; }
.grid .on { color: #f5f3ef; text-shadow: 0 0 3px rgba(245,243,239,0.8), 0 0 12px rgba(245,243,239,0.5), 0 0 28px rgba(245,243,239,0.28); }
.dot { position: absolute; width: 9px; height: 9px; margin: -4.5px; border-radius: 50%; background: rgba(255,255,255,0.12); }
.dot.on { background: #f5f3ef; box-shadow: 0 0 10px rgba(245,243,239,0.7); }
</style></head><body><div class="icon"><div class="grid">${cells}</div>
<i class="dot on" style="left:215px;top:432px"></i><i class="dot" style="left:242px;top:432px"></i>
<i class="dot" style="left:269px;top:432px"></i><i class="dot" style="left:296px;top:432px"></i>
</div></body></html>`;

const executablePath = process.env.CHROME_PATH ?? findHeadlessShell();
if (!executablePath) {
  console.error("no Chromium found: set CHROME_PATH");
  process.exit(2);
}
const browser = await chromium.launch({ executablePath });
try {
  for (const size of [512, 192, 180]) {
    const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: size / 512 });
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    const name = size === 180 ? "apple-touch-icon.png" : `icon-${size}.png`;
    await page.screenshot({ path: join(out, name) });
    await page.close();
    console.log(`wrote pwa/${name}`);
  }
} finally {
  await browser.close();
}

function findHeadlessShell() {
  for (const cache of [join(homedir(), "Library/Caches/ms-playwright"), join(homedir(), ".cache/ms-playwright")]) {
    if (!existsSync(cache)) continue;
    const builds = readdirSync(cache)
      .filter((d) => d.startsWith("chromium_headless_shell-"))
      .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]));
    for (const build of builds) {
      for (const platform of ["chrome-headless-shell-mac-arm64", "chrome-headless-shell-mac-x64", "chrome-headless-shell-linux64"]) {
        const exe = join(cache, build, platform, "chrome-headless-shell");
        if (existsSync(exe)) return exe;
      }
    }
  }
  return undefined;
}
