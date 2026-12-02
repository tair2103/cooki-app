// src/lib/inputLimits.ts
// Size and input limits for the API routes. Pure logic, so it is easy to test.
// The idea: never read a huge request body, and never trust the amount or length of data sent by the browser.

export const MAX_JSON_BODY_BYTES = 200_000; // 200KB: more than enough for a large pantry
export const MAX_IMPORT_JSON_BYTES = 120_000; // pasted text of up to 15,000 Hebrew characters
export const MAX_ITEMS = 300; // pantry items sent for recipe generation
export const MAX_ITEM_NAME = 60;
export const MAX_ITEM_QUANTITY = 40;

export type SizeProblem = { status: number; error: string };

// Checks the Content-Length header before reading the body. Without a valid header the request is rejected (we cannot know how much will arrive).
export function checkBodySize(contentLength: string | null, maxBytes: number): SizeProblem | null {
  if (contentLength === null || !/^\d{1,12}$/.test(contentLength.trim())) {
    return { status: 411, error: "הבקשה לא תקינה (חסר גודל)." };
  }
  if (Number(contentLength) > maxBytes) {
    return { status: 413, error: "הבקשה גדולה מדי." };
  }
  return null;
}

export type PantryInput = { item_name: string; quantity: string };

// Takes untrusted data and returns a clean list: at most MAX_ITEMS items, with short names and quantities.
// null if it is not an array at all.
export function sanitizePantryItems(raw: unknown): PantryInput[] | null {
  if (!Array.isArray(raw)) return null;
  const out: PantryInput[] = [];
  for (const row of raw) {
    if (out.length >= MAX_ITEMS) break;
    if (!row || typeof row !== "object") continue;
    const { item_name, quantity } = row as { item_name?: unknown; quantity?: unknown };
    if (typeof item_name !== "string") continue;
    const name = item_name.replace(/[\u0000-\u001F\u007F-\u009F]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_ITEM_NAME);
    if (!name) continue;
    const qty =
      typeof quantity === "string" || typeof quantity === "number"
        ? String(quantity).replace(/[\u0000-\u001F\u007F-\u009F]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_ITEM_QUANTITY)
        : "";
    out.push({ item_name: name, quantity: qty });
  }
  return out;
}
