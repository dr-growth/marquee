import type { WordKey, WordPlacement } from "./types";

// Marquee's own letter grid: 12 letters by 11 rows. Do not swap in the common 11x10 word-clock
// grid: that arrangement is a registered trademark (US 5999211 and 8217981).
// Do not add four lights that count the minutes between the five-minute words either, in the
// corners or in a row: US patent 9041632 claims both.
export const GRID = [
  "OITGISKAHALF",
  "TENRQUARTERM",
  "VTWENTYLFIVE",
  "PASTKRUTOGHM",
  "SEVENDTHREEB",
  "HTWELVEPFOUR",
  "SIXCMELEVENY",
  "LNINERWEIGHT",
  "ONEKGFBTWOHD",
  "RTENBMAFIVEL",
  "PKUOCLOCKRGV",
] as const;

export const WORDS: Record<WordKey, WordPlacement> = {
  IT: { row: 0, start: 1, end: 2 },
  IS: { row: 0, start: 4, end: 5 },
  A: { row: 0, start: 7, end: 7 },
  HALF: { row: 0, start: 8, end: 11 },
  MINUTE_TEN: { row: 1, start: 0, end: 2 },
  QUARTER: { row: 1, start: 4, end: 10 },
  TWENTY: { row: 2, start: 1, end: 6 },
  MINUTE_FIVE: { row: 2, start: 8, end: 11 },
  PAST: { row: 3, start: 0, end: 3 },
  TO: { row: 3, start: 7, end: 8 },
  HOUR_SEVEN: { row: 4, start: 0, end: 4 },
  HOUR_THREE: { row: 4, start: 6, end: 10 },
  HOUR_TWELVE: { row: 5, start: 1, end: 6 },
  HOUR_FOUR: { row: 5, start: 8, end: 11 },
  HOUR_SIX: { row: 6, start: 0, end: 2 },
  HOUR_ELEVEN: { row: 6, start: 5, end: 10 },
  HOUR_NINE: { row: 7, start: 1, end: 4 },
  HOUR_EIGHT: { row: 7, start: 7, end: 11 },
  HOUR_ONE: { row: 8, start: 0, end: 2 },
  HOUR_TWO: { row: 8, start: 7, end: 9 },
  HOUR_TEN: { row: 9, start: 1, end: 3 },
  HOUR_FIVE: { row: 9, start: 7, end: 10 },
  OCLOCK: { row: 10, start: 3, end: 8 },
};
