// src/lib/categoryOrder.ts
// The category order chosen by the user, saved to their account (through lib/uiStore.ts).
import { DEFAULT_ORDER } from "@/lib/categories";
import { getUi, patchUi } from "@/lib/uiStore";

// Cleans a saved value: known categories only, no duplicates,
// and missing categories (for example ones added later) are appended at the end.
export function normalizeOrder(saved: unknown): string[] {
  const valid = Array.isArray(saved)
    ? saved.filter((c): c is string => typeof c === "string" && DEFAULT_ORDER.includes(c))
    : [];
  const unique = Array.from(new Set(valid));
  return [...unique, ...DEFAULT_ORDER.filter((c) => !unique.includes(c))];
}

export function loadOrder(): string[] {
  return normalizeOrder(getUi().categoryOrder);
}

export function saveOrder(order: string[]) {
  patchUi({ categoryOrder: order });
}

// Moves a category one step up or down relative to the categories currently shown.
// Empty categories are hidden, so we swap with the visible neighbor and not the neighbor in the full list,
// otherwise clicking the arrow would look like nothing happened.
export function moveAmongVisible(
  order: string[],
  category: string,
  visible: string[],
  dir: -1 | 1
): string[] {
  const vi = visible.indexOf(category);
  const neighbor = vi === -1 ? undefined : visible[vi + dir];
  if (neighbor === undefined) return order;

  const next = [...order];
  const a = next.indexOf(category);
  const b = next.indexOf(neighbor);
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

export function resetOrder(): string[] {
  patchUi({ categoryOrder: [] });
  return DEFAULT_ORDER;
}
