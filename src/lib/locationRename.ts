// src/lib/locationRename.ts
// Renames a pantry location without losing items. Pure logic (no DB).
//
// If the new name already exists as a location, the items move into it. By the pantry merge rule
// (same name and same location = one item), an item with the same name already in the target location is merged into it.
import { NO_LOCATION } from "@/lib/locations";
import { mergeQuantities } from "@/lib/quantity";
import { sameName } from "@/lib/pantryCheck";

export type RenameItem = { id: string; name: string; amount: string | null; location: string | null };

export type RenamePlan = {
  moveIds: string[]; // items that simply get the new location name
  merges: { keepId: string; amount: string; deleteIds: string[] }[]; // items that merge into an existing item at the target
  mergedCount: number; // how many items were merged (and deleted as separate rows)
};

export const MAX_LOCATION_LENGTH = 40;

// Returns an error message, or null if it is fine to continue
export function validateRename(from: string, to: string): string | null {
  const name = to.trim();
  if (!name) return "צריך להקליד שם למיקום.";
  if (name.length > MAX_LOCATION_LENGTH) return `שם המיקום ארוך מדי (עד ${MAX_LOCATION_LENGTH} תווים).`;
  if (name === NO_LOCATION) return `"${NO_LOCATION}" שמור לפריטים בלי מיקום ואי אפשר להשתמש בו כשם.`;
  if (name === from.trim()) return "זה כבר השם של המיקום.";
  return null;
}

export function planRename(items: RenameItem[], from: string, to: string): RenamePlan {
  const src = from.trim();
  const dst = to.trim();

  // Items already at the target (updated as we go, so two identical items being moved also merge)
  const target = items
    .filter((i) => (i.location ?? "").trim() === dst)
    .map((i) => ({ id: i.id, name: i.name, amount: i.amount ?? "" }));

  const moveIds: string[] = [];
  const mergeMap = new Map<string, { amount: string; deleteIds: string[] }>();

  for (const item of items.filter((i) => (i.location ?? "").trim() === src)) {
    const hit = target.find((t) => sameName(t.name, item.name));
    if (hit) {
      hit.amount = mergeQuantities(hit.amount, item.amount ?? "");
      const entry = mergeMap.get(hit.id) ?? { amount: hit.amount, deleteIds: [] };
      entry.amount = hit.amount;
      entry.deleteIds.push(item.id);
      mergeMap.set(hit.id, entry);
    } else {
      moveIds.push(item.id);
      target.push({ id: item.id, name: item.name, amount: item.amount ?? "" });
    }
  }

  const merges = Array.from(mergeMap, ([keepId, v]) => ({ keepId, amount: v.amount, deleteIds: v.deleteIds }));
  return { moveIds, merges, mergedCount: merges.reduce((n, m) => n + m.deleteIds.length, 0) };
}

// Replaces a name in a saved name list (location order, collapsed locations). If the new name is already in the list, the old one is simply removed.
export function renameInList(list: string[], from: string, to: string): string[] {
  const out: string[] = [];
  for (const l of list) {
    const name = l === from ? to : l;
    if (!out.includes(name)) out.push(name);
  }
  return out;
}
