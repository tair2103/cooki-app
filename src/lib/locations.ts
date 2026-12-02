// src/lib/locations.ts
// Pantry locations: defaults, plus any location the user types in.
import { getUi, patchUi } from "@/lib/uiStore";

export const NO_LOCATION = "ללא מיקום";
export const DEFAULT_LOCATIONS = ["מקרר", "מקפיא", "ארון", "מזווה"];

// Display order: the defaults, then custom locations alphabetically, and finally "no location"
export function orderedLocations(used: string[]): string[] {
  const custom = Array.from(new Set(used))
    .filter((l) => l !== NO_LOCATION && !DEFAULT_LOCATIONS.includes(l))
    .sort((a, b) => a.localeCompare(b, "he"));
  return [...DEFAULT_LOCATIONS, ...custom, NO_LOCATION];
}

// ---- The location order chosen by the user (saved to their account through lib/uiStore.ts) ----

// The display order (excluding "no location", which is always last): first what was saved and still exists,
// then new locations that were not ordered yet, in the default order.
// hidden = default locations the user deleted. They disappear from the suggestions unless they still contain items.
export function applyLocationOrder(saved: string[], used: string[], hidden: string[] = []): string[] {
  const universe = orderedLocations(used).filter(
    (l) => l !== NO_LOCATION && !(hidden.includes(l) && !used.includes(l))
  );
  const unique = Array.from(new Set(saved));
  return [...unique.filter((l) => universe.includes(l)), ...universe.filter((l) => !unique.includes(l))];
}

// Locations that are currently empty are kept too, so that if they come back they return to their place
export function mergeSavedOrder(newOrder: string[], saved: string[]): string[] {
  return [...newOrder, ...saved.filter((l) => !newOrder.includes(l))];
}

export function loadLocationOrder(): string[] {
  return getUi().locationOrder;
}

export function saveLocationOrder(order: string[]) {
  patchUi({ locationOrder: order });
}

export function resetLocationOrder() {
  patchUi({ locationOrder: [] });
}

// ---- Default locations the user deleted ----
export function loadHiddenLocations(): string[] {
  return getUi().hiddenLocations.filter((l) => DEFAULT_LOCATIONS.includes(l));
}

export function saveHiddenLocations(hidden: string[]) {
  patchUi({ hiddenLocations: hidden });
}

// ---- Locations collapsed (closed) in the view ----
export function loadCollapsedLocations(): string[] {
  return getUi().collapsedLocations;
}

export function saveCollapsedLocations(collapsed: string[]) {
  patchUi({ collapsedLocations: collapsed });
}
