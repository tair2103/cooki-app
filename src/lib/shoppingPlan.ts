// src/lib/shoppingPlan.ts
// "Add missing" for a recipe: how missing ingredients enter the shopping list.
// Pure logic (no DB), so it is easy to test.
//
// The rule, for each missing ingredient:
//  - not on the list (not bought yet) -> added as a new item
//  - on the list and already added "for" this recipe -> skipped (a second click does not double the amounts)
//  - on the list for another recipe / added manually -> amounts are merged and the recipe name is recorded too
import { sameName } from "@/lib/pantryCheck";
import { mergeQuantities } from "@/lib/quantity";

// Separator between recipe names in the recipe_title field, e.g. "פסטה · שקשוקה"
export const TITLE_SEP = " · ";

export type OpenShoppingItem = { id: string; name: string; amount: string | null; recipe_title: string | null };
export type MissingIngredient = { name: string; amount: string };

export type AddMissingPlan = {
  updates: { id: string; amount: string; recipe_title: string }[];
  inserts: { name: string; amount: string }[];
  added: number; // added as a new item
  merged: number; // merged into an existing item
  skipped: number; // already on the list for this recipe
};

export function splitTitles(title: string | null): string[] {
  return (title ?? "")
    .split(TITLE_SEP)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function planAddMissing(
  existing: OpenShoppingItem[],
  missing: MissingIngredient[],
  recipeTitle: string
): AddMissingPlan {
  const title = recipeTitle.trim();
  // Current state of every existing item we touched, so two similar ingredients in the same recipe do not overwrite each other
  const touched = new Map<string, { amount: string; titles: string[] }>();
  const inserts: { name: string; amount: string }[] = [];
  let added = 0;
  let merged = 0;
  let skipped = 0;

  for (const ing of missing) {
    const name = ing.name.trim();
    if (!name) continue;
    const amount = (ing.amount ?? "").trim();

    const match = existing.find((e) => sameName(e.name, name));
    if (match) {
      const state = touched.get(match.id) ?? { amount: match.amount ?? "", titles: splitTitles(match.recipe_title) };
      if (state.titles.includes(title)) {
        skipped++;
      } else {
        touched.set(match.id, { amount: mergeQuantities(state.amount, amount), titles: [...state.titles, title] });
        merged++;
      }
      continue;
    }

    // the same ingredient twice within the recipe itself
    const dup = inserts.find((i) => sameName(i.name, name));
    if (dup) {
      dup.amount = mergeQuantities(dup.amount, amount);
      continue;
    }
    inserts.push({ name, amount });
    added++;
  }

  return {
    updates: Array.from(touched, ([id, s]) => ({ id, amount: s.amount, recipe_title: s.titles.join(TITLE_SEP) })),
    inserts,
    added,
    merged,
    skipped,
  };
}
