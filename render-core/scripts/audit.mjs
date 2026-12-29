// Audits the built page the way hosts load it: dist/index.html over file://.
// Screenshots every scenario, then fails on any console error, any letter whose
// ink leaves its cell, a board off screen, or a host message missing.
//
//   bun run build && bun run audit [screens-dir]
//
// Needs a Chromium: CHROME_PATH, or a Playwright chrome-headless-shell in the
// ms-playwright cache (npx playwright install chromium-headless-shell).

import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const here = dirname(fileURLToPath(import.meta.url));
const page = join(here, "../dist/index.html");
const screens = resolve(process.argv[2] ?? join(here, "../../.audit/screens"));
if (!existsSync(page)) fail(`missing ${page}; run bun run build first`);
mkdirSync(screens, { recursive: true });

const executablePath = process.env.CHROME_PATH ?? findHeadlessShell();
if (!executablePath) fail("no Chromium found: set CHROME_PATH (result inconclusive, not a pass)");

// 19:42 reads "IT IS TWENTY TO EIGHT" with two minute dots.
const EVENING = new Date(2026, 11, 16, 19, 42, 0);
const NIGHT = new Date(2026, 11, 16, 23, 12, 0);
const SCREENS = {
  phone: { width: 390, height: 844 },
  ipad: { width: 1024, height: 1366 },
  tv: { width: 1920, height: 1080 },
  laptop: { width: 1512, height: 982 },
  ultrawide: { width: 5120, height: 1440 },
  settings: { width: 1280, height: 800 },
};

const neonLeft = { v: 1, theme: "neon", align: "left", weight: 900, spacing: 0.6, scale: 0.8 };
const heavyTight = { v: 1, theme: "paper", glow: 0, weight: 900, spacing: 0, scale: 1 };

const failures = [];
const check = (ok, message) => {
  if (!ok) failures.push(message);
};

const browser = await chromium.launch({ executablePath, args: ["--disable-gpu"] });
try {
  for (const [name, viewport] of Object.entries(SCREENS)) {
    if (name === "settings") continue;
    const s = await open(`default-${name}`, { viewport });
    check((await s.page.$('link[rel="manifest"]')) === null, `${name}: file:// page links a manifest it cannot load`);
    await shot(s, `${name}-${viewport.width}x${viewport.height}`);
    await s.expectWords("IT IS TWENTY TO EIGHT", 2);
    await s.close();
  }

  for (const viewport of [SCREENS.tv, SCREENS.ultrawide]) {
    const s = await open("hash-neon-left", { viewport, hash: hashFor(neonLeft) });
    const g = await s.geometry();
    check(g.lit === "#ff4f9a", `hash link: lit color ${g.lit}, expected neon #ff4f9a`);
    check(g.weight === "900", `hash link: weight ${g.weight}`);
    check(g.board.x === g.board.y, `hash link: left aligned board x ${g.board.x} != margin ${g.board.y}`);
    await shot(s, `hash-neon-left-${viewport.width}x${viewport.height}`);
    await s.close();
  }

  for (const viewport of [SCREENS.phone, SCREENS.ultrawide]) {
    const s = await open("heavy-tight", { viewport, hash: hashFor(heavyTight) });
    await shot(s, `paper-900-tight-${viewport.width}x${viewport.height}`);
    await s.close();
  }

  {
    const s = await open("night", {
      viewport: SCREENS.tv,
      time: NIGHT,
      hash: hashFor({ v: 1, burnInShift: true, nightDim: { enabled: true, from: 22, to: 7, level: 0.3 } }),
    });
    const dim = await s.page.$eval(".night", (el) => getComputedStyle(el).opacity);
    check(Math.abs(Number(dim) - 0.7) < 0.01, `night dim overlay opacity ${dim}, expected 0.7`);
    await s.expectWords("IT IS TEN PAST ELEVEN", 2);
    await shot(s, "night-dim-1920x1080");
    await s.close();
  }

  // Plain browser: any key opens the panel, the remote drives it, Back closes.
  for (const [name, viewport] of [
    ["tv", SCREENS.tv],
    ["phone", SCREENS.phone],
    ["ipad", SCREENS.ipad],
  ]) {
    const s = await open(`panel-${name}`, { viewport });
    await s.page.keyboard.press("ArrowDown");
    await s.page.waitForSelector(".panel");
    check(await focusedRow(s.page) === "theme", `${name}: first row not focused after opening with a key`);
    if (name === "tv") {
      for (let i = 0; i < 4; i++) await s.page.keyboard.press("ArrowDown");
      check(await focusedRow(s.page) === "glow", `tv: ArrowDown x4 should reach glow, got ${await focusedRow(s.page)}`);
      await s.page.keyboard.press("ArrowRight");
      const glow = await s.page.$eval('[data-row="glow"]', (el) => el.getAttribute("aria-valuenow"));
      check(glow === "0.65", `tv: ArrowRight on glow gave ${glow}`);
      await s.page.waitForTimeout(500);
      await shot(s, "panel-focus-tv-1920x1080");
      const stored = await s.page.evaluate(() => JSON.parse(localStorage.getItem("marquee.settings") ?? "null"));
      check(stored?.glow === 0.65, "tv: change not persisted to localStorage");
      await s.page.keyboard.press("Escape");
      await s.page.waitForSelector(".panel", { state: "detached" });
      check(/#s=/.test(s.page.url()), `tv: URL hash not updated after closing: ${s.page.url()}`);
    } else {
      await s.page.waitForTimeout(500);
      await shot(s, `panel-${name}-${viewport.width}x${viewport.height}`);
    }
    await s.close();
  }

  // Mouse and idle behaviour in a plain browser.
  {
    const s = await open("gestures", { viewport: SCREENS.laptop });
    await s.page.mouse.move(700, 500);
    await s.page.clock.runFor(3_500);
    check((await s.page.$('.browser[data-cursor="hidden"]')) !== null, "gestures: cursor still shown after 3 s still");
    await s.page.mouse.dblclick(700, 500);
    await s.page.clock.runFor(500);
    await s.page.waitForTimeout(400); // fullscreen applies on a real rendering step
    check(await s.page.evaluate(() => document.fullscreenElement !== null), "gestures: double click did not enter fullscreen");
    check((await s.page.$(".panel")) === null, "gestures: double click also opened the panel");
    await s.page.mouse.dblclick(700, 500);
    await s.page.clock.runFor(500);
    await s.page.waitForTimeout(400);
    check(await s.page.evaluate(() => document.fullscreenElement === null), "gestures: second double click did not leave fullscreen");
    await s.page.mouse.click(700, 500);
    await s.page.clock.runFor(400);
    check((await s.page.$(".panel")) !== null, "gestures: a click did not open the panel");
    await s.page.clock.runFor(10_500);
    await s.page.waitForSelector(".panel", { state: "detached", timeout: 3_000 }).catch(() => check(false, "gestures: panel still open after 10 idle seconds"));
    await s.close();
  }

  // Host modes, with a stub message handler standing in for WKWebView.
  {
    const s = await open("wallpaper", { viewport: SCREENS.laptop, host: "wallpaper", webkit: true });
    await s.page
      .waitForFunction(() => window.__messages.some((m) => m.type === "tick"), null, { timeout: 5_000 })
      .catch(() => check(false, "wallpaper: no tick reached the host within 5 s"));
    let messages = await s.messages();
    check(messages.filter((m) => m.type === "ready").length === 1, "wallpaper: expected exactly one ready");
    check(messages[0]?.type === "ready", `wallpaper: first message is ${messages[0]?.type}, expected ready`);
    const first = messages.find((m) => m.type === "tick");
    check(first?.words === "IT IS TWENTY TO EIGHT", `wallpaper: tick words ${first?.words}`);
    check(typeof first?.at === "number", "wallpaper: tick has no epoch ms");

    await s.page.clock.runFor(3 * 60_000 + 1_000); // across 19:45
    messages = await s.messages();
    check(messages.some((m) => m.type === "tick" && m.words === "IT IS A QUARTER TO EIGHT"), "wallpaper: no tick after the minute boundary");
    await s.expectWords("IT IS A QUARTER TO EIGHT", 0);
    const before = messages.length;
    await s.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    check((await s.messages()).length === before + 1, "wallpaper: visibilitychange did not tick");

    await s.page.keyboard.press("ArrowDown");
    await s.page.mouse.click(400, 400);
    await s.page.clock.runFor(1_000);
    check((await s.page.$(".panel")) === null, "wallpaper: a panel opened in host mode");

    await s.page.evaluate(() => window.marquee.apply({ v: 1, theme: "mint" }));
    await s.page.waitForTimeout(900); // past the 700 ms color fade
    const g = await s.geometry();
    check(g.lit === "#a6f4d2", `wallpaper: window.marquee.apply did not apply mint (lit ${g.lit})`);
    check((await s.messages()).every((m) => m.type !== "settings"), "wallpaper: posted settings");
    await shot(s, "wallpaper-host-applied-mint-1512x982");
    await s.close();
  }

  {
    const s = await open("settings-host", { viewport: SCREENS.settings, host: "settings", webkit: true });
    await s.page.waitForSelector(".panel.docked");
    await s.page.keyboard.press("ArrowRight"); // theme row is focused: ember -> paper
    const posted = (await s.messages()).filter((m) => m.type === "settings");
    check(posted.length === 1 && posted[0].settings.theme === "paper", `settings host: posted ${JSON.stringify(posted)}`);
    await s.page.keyboard.press("ArrowLeft");
    await s.page.evaluate(() => window.marquee.apply({ v: 1, theme: "ember", align: "left" }));
    check((await s.messages()).filter((m) => m.type === "settings").length === 2, "settings host: apply echoed a settings message");
    await s.page.keyboard.press("Escape");
    check((await s.page.$(".panel.docked")) !== null, "settings host: Escape closed the docked panel");
    await s.page.waitForTimeout(400);
    await shot(s, "settings-host-1280x800");
    await s.close();
  }
  // The web deploy: dist plus pwa/ over http, as GitHub Pages serves them.
  {
    const server = await serveWeb();
    const s = await open("web", { viewport: SCREENS.ipad, url: server.url });
    const manifest = await s.page.$eval('link[rel="manifest"]', (l) => l.href).catch(() => undefined);
    check(manifest === `${server.url}manifest.webmanifest`, `web: manifest link ${manifest}`);
    const files = ["sw.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
    const statuses = await s.page.evaluate((names) => Promise.all(names.map((n) => fetch(n).then((r) => r.status))), files);
    check(statuses.every((status) => status === 200), `web: PWA files answered ${statuses}`);
    await s.close();
    server.close();
  }

  await auditOffline();
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(`\n${failures.length} audit failure(s):\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(`\naudit passed; screenshots in ${screens}`);

async function open(label, { viewport, hash = "", host, webkit = false, time = EVENING, url = pathToFileURL(page).href }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const p = await context.newPage();
  const errors = [];
  p.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") errors.push(`${m.type()}: ${m.text()}`);
  });
  p.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await p.clock.install({ time });
  await p.addInitScript(
    ({ host, webkit }) => {
      if (webkit) {
        window.__messages = [];
        window.webkit = { messageHandlers: { marquee: { postMessage: (m) => window.__messages.push(JSON.parse(JSON.stringify(m))) } } };
      }
      if (host) window.__MARQUEE__ = { host, settings: { v: 1 } };
    },
    { host, webkit },
  );
  await p.goto(url + hash);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForSelector(".board");
  await p.clock.runFor(2_000); // first paint, ready, first tick

  const session = {
    page: p,
    messages: () => p.evaluate(() => window.__messages ?? []),
    geometry: () => p.evaluate(measure),
    expectWords: async () => {},
    close: async () => {
      check(errors.length === 0, `${label}: console ${errors.join(" | ")}`);
      const g = await p.evaluate(measure);
      check(g.overflow.length === 0, `${label}: ${g.overflow.length} letters leave their cell, e.g. ${JSON.stringify(g.overflow[0])}`);
      check(g.board.inside, `${label}: board off screen ${JSON.stringify(g.board)}`);
      await context.close();
    },
  };
  session.expectWords = (words, dots) =>
    p.evaluate(measure).then((g) => {
      check(g.label === words, `${label}: board reads "${g.label}", expected "${words}"`);
      check(g.litText === words.replace(/ /g, ""), `${label}: lit letters "${g.litText}"`);
      check(g.dotsOn === dots, `${label}: ${g.dotsOn} minute dots lit, expected ${dots}`);
    });
  return session;
}

async function shot(session, name) {
  await session.page.screenshot({ path: join(screens, `${name}.png`) });
}

// The installed app: opens with the server gone, never waits on a stalled or
// broken one, and shows a new deploy the next time it is opened.
async function auditOffline() {
  const server = await serveWeb();
  const context = await browser.newContext({ viewport: SCREENS.phone });
  const errors = [];
  const launch = async (label, path = "") => {
    const p = await context.newPage();
    p.on("pageerror", (e) => errors.push(`${label}: ${e.message}`));
    const started = Date.now();
    const loaded = await p.goto(server.url + path, { timeout: 10_000 }).then(() => true, () => false);
    const board = loaded && (await p.waitForSelector(".board", { timeout: 3_000 }).then(() => true, () => false));
    check(board, `offline: ${label}: no clock`);
    const build = await p.evaluate(() => document.documentElement.dataset.build ?? "first").catch(() => undefined);
    return { p, build, ms: Date.now() - started };
  };
  const stamp = (build) => (html) => html.replace("<html ", `<html data-build="${build}" `);

  try {
    server.state.files["about.html"] = undefined; // not deployed yet
    const first = await launch("first visit");
    const active = await first.p.evaluate(() =>
      Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((r) => setTimeout(r, 5_000, false))]),
    );
    check(active, "offline: the worker never became active");
    await first.p.close();

    server.state.mode = "down";
    for (const path of ["", "index.html", `?source=home${hashFor(neonLeft)}`]) {
      const { p } = await launch(`server down, /${path.slice(0, 12)}`, path);
      if (path.includes("#")) {
        const lit = await p.$eval(".stage", (el) => el.style.getPropertyValue("--lit")).catch(() => undefined);
        check(lit === "#ff4f9a", `offline: saved look lost, lit ${lit}`);
      }
      const statuses = await p.evaluate(
        (names) => Promise.all(names.map((n) => fetch(n).then((r) => r.status, () => "failed"))),
        ["manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"],
      ).catch((e) => [e.message]);
      check(statuses.every((status) => status === 200), `offline: web app files answered ${statuses}`);
      await p.close();
    }

    server.state.mode = "up";
    server.state.edit = stamp("second");
    server.state.files["about.html"] = "<h1>about</h1>"; // a later deploy adds it
    let run = await launch("after a deploy");
    check(run.build === "second", `offline: a new deploy did not show on the next open (got ${run.build})`);
    await run.p.close();

    for (const mode of ["error", "cut", "stall"]) {
      server.state.mode = mode;
      server.state.edit = stamp(mode);
      run = await launch(`server ${mode}`);
      check(run.build === "second", `offline: server ${mode}: opened "${run.build}", expected the saved copy`);
      check(run.ms < 5_000, `offline: server ${mode}: took ${run.ms} ms to open`);
      await run.p.close();
    }

    server.state.mode = "down";
    const about = await context.newPage();
    await about.goto(`${server.url}about.html`).catch(() => undefined);
    const heading = await about.$eval("h1", (el) => el.textContent).catch(() => undefined);
    check(heading === "about", `offline: about.html, never opened online, shows "${heading}"`);
    await about.close();
    run = await launch("down after bad answers");
    check(run.build === "second", `offline: a bad answer replaced the saved copy with "${run.build}"`);
    await run.p.close();
    check(errors.length === 0, `offline: ${errors.join(" | ")}`);
  } finally {
    await context.close();
    server.close();
  }
}

// state.mode breaks the server on purpose: "down" drops every connection,
// "error" answers 500, "cut" drops the connection halfway through the page,
// "stall" sends half the page and then nothing. state.edit rewrites the page.
// state.files replaces a file by name; undefined makes it a 404.
function serveWeb() {
  const state = { mode: "up", files: {}, edit: (html) => html };
  const types = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webmanifest": "application/manifest+json" };
  const server = createServer((request, response) => {
    if (state.mode === "down") return request.socket.destroy();
    if (state.mode === "error") return response.writeHead(500, { "content-type": "text/html" }).end("broken");
    const name = new URL(request.url, "http://x").pathname.slice(1) || "index.html";
    if (name in state.files) {
      const body = state.files[name];
      return response.writeHead(body === undefined ? 404 : 200, { "content-type": "text/html" }).end(body);
    }
    const file = [join(here, "../dist", name), join(here, "../pwa", name)].find((f) => !name.includes("..") && existsSync(f));
    if (!file) return response.writeHead(404).end();
    response.writeHead(200, { "content-type": types[name.slice(name.lastIndexOf("."))] ?? "application/octet-stream" });
    if (name !== "index.html") return response.end(readFileSync(file));
    const html = state.edit(readFileSync(file, "utf8"));
    if (state.mode === "up") return response.end(html);
    response.write(html.slice(0, html.length / 2), () => state.mode === "cut" && request.socket.destroy());
  });
  return new Promise((done) => server.listen(0, "127.0.0.1", () => done({ url: `http://127.0.0.1:${server.address().port}/`, state, close: () => (server.close(), server.closeAllConnections()) })));
}

function focusedRow(p) {
  return p.evaluate(() => document.activeElement?.getAttribute("data-row"));
}

function hashFor(settings) {
  return `#s=${Buffer.from(JSON.stringify(settings)).toString("base64url")}`;
}

// Runs in the page. Ink box per letter from Geist Mono's measured metrics:
// ascent 1.01 em above the text box's baseline offset, caps reach 0.726 em,
// Q's tail 0.12 em below the baseline, ink inside the 0.6 em advance.
function measure() {
  const board = document.querySelector(".board");
  const letters = document.querySelector(".letters");
  const rect = board.getBoundingClientRect();
  // An open panel scales the board; rects are scaled, computed styles are not.
  const fontSize = parseFloat(getComputedStyle(letters).fontSize) * (rect.width / board.offsetWidth);
  const box = letters.getBoundingClientRect();
  const cellW = box.width / 11;
  const cellH = box.height / 10;
  const overflow = [];
  let litText = "";
  for (const cell of document.querySelectorAll(".cell")) {
    const c = cell.getBoundingClientRect();
    // Cells must keep the size the layout gave them, inside the letters box;
    // otherwise a grown cell would hide a glyph that does not fit.
    if (Math.abs(c.width - cellW) > 0.5 || Math.abs(c.height - cellH) > 0.5 || c.left < box.left - 0.5 || c.right > box.right + 0.5 || c.top < box.top - 0.5 || c.bottom > box.bottom + 0.5) {
      overflow.push({ letter: cell.textContent, grownCell: [c.left, c.top, c.width, c.height], expected: [cellW, cellH] });
    }
    const range = document.createRange();
    range.selectNodeContents(cell);
    const t = range.getBoundingClientRect();
    const baseline = t.top + 1.01 * fontSize;
    const ink = { left: t.left, right: t.left + 0.6 * fontSize, top: baseline - 0.726 * fontSize, bottom: baseline + 0.12 * fontSize };
    if (ink.left < c.left - 0.5 || ink.right > c.right + 0.5 || ink.top < c.top - 0.5 || ink.bottom > c.bottom + 0.5) {
      overflow.push({ letter: cell.textContent, cell: [c.left, c.top, c.width, c.height], ink });
    }
    if (cell.classList.contains("on")) litText += cell.textContent;
  }
  const stage = document.querySelector(".stage");
  return {
    label: board.getAttribute("aria-label"),
    litText,
    dotsOn: document.querySelectorAll(".dot.on").length,
    overflow,
    lit: stage.style.getPropertyValue("--lit"),
    weight: getComputedStyle(letters).fontWeight,
    fontSize,
    board: {
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      edge: Math.round(rect.width),
      inside: rect.left >= -0.5 && rect.top >= -0.5 && rect.right <= innerWidth + 0.5 && rect.bottom <= innerHeight + 0.5,
    },
  };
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

function fail(message) {
  console.error(message);
  process.exit(2);
}
