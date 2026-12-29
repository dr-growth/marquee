// Marquee word clock for the iPhone. Three separate parts: LETTERS (the face), THEMES (the colors), layout (render).

// LETTERS. Marquee's own face, as in render-core/src/clock/core/layout/marqueeGrid.ts, and the rules of core/time. To change the face, change only GRID and WORDS:
// every size below is worked out from the number of columns and rows.
const GRID = ["OITGISKAHALF", "TENRQUARTERM", "VTWENTYLFIVE", "PASTKRUTOGHM", "SEVENDTHREEB", "HTWELVEPFOUR", "SIXCMELEVENY", "LNINERWEIGHT", "ONEKGFBTWOHD", "RTENBMAFIVEL", "PKUOCLOCKRGV"];
// word: [row, first column, last column]
const WORDS = { IT: [0, 1, 2], IS: [0, 4, 5], A: [0, 7, 7], HALF: [0, 8, 11], M10: [1, 0, 2], QUARTER: [1, 4, 10], TWENTY: [2, 1, 6], M5: [2, 8, 11], PAST: [3, 0, 3], TO: [3, 7, 8], H7: [4, 0, 4], H3: [4, 6, 10],
  H12: [5, 1, 6], H4: [5, 8, 11], H6: [6, 0, 2], H11: [6, 5, 10], H9: [7, 1, 4], H8: [7, 7, 11], H1: [8, 0, 2], H2: [8, 7, 9], H10: [9, 1, 3], H5: [9, 7, 10], OCLOCK: [10, 3, 8] };
const COLS = GRID[0].length, ROWS = GRID.length;

const RULES = { 0: [null, []], 5: ["PAST", ["M5"]], 10: ["PAST", ["M10"]], 15: ["PAST", ["A", "QUARTER"]], 20: ["PAST", ["TWENTY"]], 25: ["PAST", ["TWENTY", "M5"]], 30: ["PAST", ["HALF"]],
  35: ["TO", ["TWENTY", "M5"]], 40: ["TO", ["TWENTY"]], 45: ["TO", ["A", "QUARTER"]], 50: ["TO", ["M10"]], 55: ["TO", ["M5"]] };
const SAY = { A: "a", QUARTER: "quarter", TWENTY: "twenty", M5: "five", M10: "ten", HALF: "half", PAST: "past", TO: "to" };
const HOURS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

// THEMES. ink is the `lit` of render-core/src/settings/model.ts, and so is the `bg` of Ember and Paper. dim is the opacity of an unlit letter.
// The Home Screen lays a pale veil on each widget, which turns any near black into the same gray. So Mono, Neon and Mint
// have a lighter ground here than on the desktop: each keeps its own color.
// Paper turns over in dark mode, so that it never shines at night. The others are dark in both modes.
const THEMES = {
  Ember: { bg: "#000000", ink: "#F5F3EF", dim: 0.28 },
  Paper: { bg: { light: "#ECE8E1", dark: "#1D1C1A" }, ink: { light: "#1D1C1A", dark: "#ECE8E1" }, dim: 0.28 },
  Mono: { bg: "#2C2C2E", ink: "#E8E8E8", dim: 0.28 },
  Neon: { bg: "#26162C", ink: "#FF4F9A", dim: 0.28 },
  Mint: { bg: "#162C23", ink: "#A6F4D2", dim: 0.28 },
};
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
const alpha = (c, a) => (typeof c === "string" ? c + a : { light: c.light + a, dark: c.dark + a });
// STYLES of small and medium. Rows: 4 rows of the face, larger. Full grid: the whole face. Words: the time in plain type. The other sizes always show the whole face.
// Edit Widget has room for 1 list, so each choice names a theme and a style: "Neon, Words".
const STYLES = ["Rows", "Full grid", "Words"], CHOICES = Object.keys(THEMES).flatMap(theme => STYLES.map(style => theme + ", " + style));
const choiceOf = ctx => settingsOf(ctx).option.split(", ");
const themeOf = ctx => { const { bg, ink, dim } = THEMES[choiceOf(ctx)[0]] ?? THEMES.Ember; return { bg, ink, dim, second: alpha(ink, "B3") }; };

const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// The words of this moment, as in resolveTimeWords.ts.
function timeAt(now, zone) {
  const p = {};
  for (const { type, value } of formatOf("en-US", { timeZone: zone, hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date(now))) p[type] = +value;
  const h = p.hour % 24, m = p.minute, step = Math.floor(m / 5) * 5, [rel, mins] = RULES[step];
  const hour = ((rel === "TO" ? h + 1 : h) % 12) || 12;
  const keys = ["IT", "IS", ...mins, ...(rel ? [rel] : []), "H" + hour, ...(rel ? [] : ["OCLOCK"])];
  const minPart = mins.map(k => SAY[k]).join(" "), hourPart = HOURS[hour] + (rel ? "" : " o'clock");
  return { keys, rel: rel && SAY[rel], mins: mins.filter(k => k !== "A").map(k => SAY[k]), minPart, hourPart, hourWord: HOURS[hour],
    sentence: ["it is", minPart, rel ? SAY[rel] : "", hourPart].filter(Boolean).join(" ") };
}

const ADVANCE = 0.618, LINE = 1.2; // SF Mono: the width of a letter and the height of a line, as shares of the font size

// Letters in a box of w x h, inside the margins `side` and `top`: every letter faint, then the lit ones over them, as 2 texts.
// A picture may have about 13 parts, so there is no node for each letter.
// The faint letters take their strength from `opacity`, never from a gray or a see-through color: a clear or tinted Home Screen
// throws all colors away and keeps only opacity, and iOS or the app may swap a faint color for a solid one.
// There are no marks for the single minutes, on purpose: a patent on word clocks covers 4 such marks (US 9041632).
function board(c, t, { w, h, side, top, font, scale = 1, rows = GRID.map((_, r) => r) }) {
  const width = w - 2 * side, on = new Set();
  for (const k of t.keys) { const [r, a, b] = WORDS[k]; for (let x = a; x <= b; x++) on.add(r * COLS + x); }
  const lines = lit => rows.map(r => [...GRID[r]].map((ch, x) => (!lit || on.has(r * COLS + x) ? ch : "\u00A0")).join("")).join("\n");
  const tall = h - 2 * top;
  const tracking = Math.floor(((width / scale - COLS * font * ADVANCE) / (COLS - 1)) * 10) / 10, lineGap = Math.min(12, Math.max(0, Math.floor((tall / scale - rows.length * font * LINE) / (rows.length - 1))));
  // iOS adds the letter spacing after the last letter too: half of it to the right puts the letters in the middle.
  const txt = { font, design: "monospaced", tracking, lineGap, lineLimit: rows.length, fixedSize: true, scale, offset: { x: (tracking * scale) / 2 } };
  return ZStack({ width: w, height: h, label: cap(t.sentence) },
    Text(lines(false), { ...txt, weight: "regular", color: c.ink, opacity: c.dim }),
    Text(lines(true), { ...txt, weight: "bold", color: c.ink, accentable: true }));
}
// 4 rows of the face: those with the words of the time, and the first others if they are fewer.
function fourRows(t) {
  const lit = new Set(t.keys.map(k => WORDS[k][0]));
  for (let r = 0; lit.size < 4; r++) lit.add(r);
  return [...lit].sort((a, b) => a - b);
}

widget = {
  layout: 2,
  settings: { option: { title: "Look", type: "list", choices: CHOICES, default: "Ember, Rows" } },
  initialState: {},
  refreshMinutes: 60,
  timeline(ctx) { const step = 5 * 60000, start = Math.floor(ctx.now / step) * step; return Array.from({ length: 36 }, (_, i) => ({ at: start + (i + 1) * step, state: {} })); },
  render(ctx) {
    const f = ctx.family, style = choiceOf(ctx)[1], c = themeOf(ctx), t = timeAt(ctx.now, ctx.timeZone), side = Math.min(ctx.width, ctx.height);
    const root = { containerBackground: { linear: [c.bg, c.bg] }, color: c.ink, tint: c.ink, fullBleed: true, padding: 0, maxWidth: "infinity", maxHeight: "infinity" };
    const words = o => {
      const two = t.mins.length === 2, lines = t.rel ? [cap(t.mins[0]), two ? t.mins[1] + " " + t.rel : t.rel, t.hourWord] : [cap(t.hourWord), "o'clock"];
      return VStack({ align: "leading", spacing: 2, padding: 20, ...o },
        lines.map((s, i) => Text(s, { font: 28, weight: "bold", lineLimit: 1, minScale: 0.8, accentable: true, color: i === 1 && !two ? c.second : c.ink })));
    };
    if (f === "small" && style === "Words") return words({ ...root, padding: 20, frameAlign: "leading" });
    const w = ctx.width, h = ctx.height, tiny = { w: side, h: side, side: 20, top: 16, font: 11, scale: 0.86 }, full = { w: side, h: Math.min(h, 358), side: 28, top: 28, font: 20 };
    if (f === "small") return ZStack(root, board(c, t, style === "Rows" ? { w, h, side: 20, top: 22, font: 13, rows: fourRows(t) } : tiny));
    if (f === "large") return ZStack(root, board(c, t, full));
    if (f === "medium" && style === "Rows") return ZStack(root, board(c, t, { w, h, side: 24, top: 20, font: 20, rows: fourRows(t) }));
    // The other sizes have room beside or under the board: the date.
    const day = options => formatOf(ctx.locale, { timeZone: ctx.timeZone, ...options }).format(new Date(ctx.now)), wide = f !== "extraLarge", big = f === "medium" ? 28 : f === "extraWide" ? 48 : 34;
    const date = VStack({ align: wide ? "leading" : "center", spacing: 4, maxWidth: "infinity", frameAlign: wide ? "leading" : "center", padding: { trailing: wide ? 20 : 0 } },
      Text(day({ weekday: "long" }), { font: f === "medium" ? 15 : 20, weight: "semibold", color: c.second, lineLimit: 1 }),
      Text(day({ month: f === "medium" ? "short" : "long", day: "numeric" }), { font: big, weight: "bold", lineLimit: 1, minScale: 0.7 }));
    if (wide) return HStack({ ...root, spacing: f === "medium" ? 12 : 24 }, f !== "medium" ? board(c, t, full) : style === "Words" ? words({ width: side, height: side, frameAlign: "leading" }) : board(c, t, tiny), date);
    return VStack({ ...root, spacing: 0 }, board(c, t, full), Spacer({ minLength: 0 }), date, Spacer({ minLength: 0 }));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    // 2 lines of plain type: "Twenty past" over "one". The words have no room in the small round size, so there is none.
    rectangular: ctx => { const t = timeAt(ctx.now, ctx.timeZone); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text(cap(t.rel ? t.mins.join(" ") + " " + t.rel : t.hourWord), { font: 20, weight: "semibold", lineLimit: 1, minScale: 0.6 }),
      Text(t.rel ? t.hourWord : "o'clock", { font: 20, weight: "semibold", lineLimit: 1, minScale: 0.6 })); },
    inline: ctx => Text(cap(timeAt(ctx.now, ctx.timeZone).sentence.replace(/^it is /, ""))),
  },
};
