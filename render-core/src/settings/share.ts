import type { Settings } from "./model";

// Share links carry settings in the hash as `#s=<base64url(JSON)>`.

export function encodeShareToken(settings: Settings): string {
  const bytes = new TextEncoder().encode(JSON.stringify(settings));
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Returns the decoded JSON value, or undefined for anything that is not a
// well-formed token. Never throws; parseSettings validates the shape.
export function decodeShareToken(token: string): unknown {
  try {
    const base64 = token.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return undefined;
  }
}

export function readHashToken(hash: string): string | undefined {
  return new URLSearchParams(hash.replace(/^#/, "")).get("s") ?? undefined;
}

export function shareUrl(base: string, settings: Settings): string {
  return `${base.split("#")[0]}#s=${encodeShareToken(settings)}`;
}
