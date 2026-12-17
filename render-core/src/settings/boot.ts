import { isRecord, parseSettings, type Settings } from "./model";
import { decodeShareToken, readHashToken } from "./share";

export const HOSTS = ["wallpaper", "screensaver", "settings"] as const;
export type Host = (typeof HOSTS)[number];
export type Mode = Host | "browser";
export type SettingsOrigin = "host" | "hash" | "storage" | "default";
export type Boot = { mode: Mode; settings: Settings; origin: SettingsOrigin };

export const STORAGE_KEY = "marquee.settings";

export type BootEnv = {
  injected: unknown; // window.__MARQUEE__
  hash: string; // location.hash
  stored: string | null; // localStorage[STORAGE_KEY]
};

// The contract's precedence: injected, then hash, then localStorage, then
// defaults. The first layer present wins whole; layers never merge.
export function resolveBoot({ injected, hash, stored }: BootEnv): Boot {
  if (isRecord(injected)) {
    const host = HOSTS.find((candidate) => candidate === injected.host);
    return { mode: host ?? "browser", settings: parseSettings(injected.settings), origin: "host" };
  }
  const token = readHashToken(hash);
  const fromHash = token === undefined ? undefined : decodeShareToken(token);
  if (isRecord(fromHash)) return { mode: "browser", settings: parseSettings(fromHash), origin: "hash" };
  const fromStorage = parseJson(stored);
  if (isRecord(fromStorage)) return { mode: "browser", settings: parseSettings(fromStorage), origin: "storage" };
  return { mode: "browser", settings: parseSettings(undefined), origin: "default" };
}

function parseJson(text: string | null): unknown {
  if (text === null) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
