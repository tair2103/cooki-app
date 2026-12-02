// src/lib/homeMemory.ts
// Temporary memory of the home page: generated recipes, which ones were saved, and the selected filters.
// Kept in the browser (localStorage), so navigating away and back, or refreshing, does not erase them.
// They are cleared only by "clear recipes" or when a new batch is generated.
import type { Recipe } from "@/lib/types";
import { DEFAULT_FILTERS, normalizeFilters, type Filters } from "@/lib/filters";

import { currentSpaceId } from "@/lib/spaceScope";

const BASE_KEY = "cooki_home_state";
// Each space has its own memory: recipes generated from one space's pantry never show up in another. "Personal" keeps the old key.
const key = () => (currentSpaceId() ? `${BASE_KEY}_${currentSpaceId()}` : BASE_KEY);

export type HomeState = {
  recipes: Recipe[];
  savedIndexes: number[];
  shoppingMsgs: Record<number, string>;
  filters: Filters;
};

// Basic shape check, so old or broken data cannot crash the page
function isRecipe(r: any): r is Recipe {
  return (
    r &&
    typeof r.title === "string" &&
    Array.isArray(r.ingredients) &&
    Array.isArray(r.steps)
  );
}

export function loadHomeState(): HomeState | null {
  try {
    const raw = localStorage.getItem(key());
    if (!raw) return null;
    const data = JSON.parse(raw);

    const allRecipes: unknown[] = Array.isArray(data?.recipes) ? data.recipes : [];
    const recipes = allRecipes.filter(isRecipe);
    // if a corrupt recipe is dropped the indexes shift, so the saved markers are no longer reliable
    const sameShape = recipes.length === allRecipes.length;

    const savedIndexes: number[] =
      sameShape && Array.isArray(data?.savedIndexes)
        ? data.savedIndexes.filter(
            (i: unknown): i is number => Number.isInteger(i) && (i as number) < recipes.length
          )
        : [];

    const shoppingMsgs: Record<number, string> = {};
    if (sameShape && data?.shoppingMsgs && typeof data.shoppingMsgs === "object") {
      for (const [k, v] of Object.entries(data.shoppingMsgs)) {
        if (typeof v === "string") shoppingMsgs[Number(k)] = v;
      }
    }

    return { recipes, savedIndexes, shoppingMsgs, filters: normalizeFilters(data?.filters) };
  } catch {
    return null;
  }
}

export function saveHomeState(state: HomeState) {
  try {
    localStorage.setItem(key(), JSON.stringify(state));
  } catch (e) {
    console.error("שמירת זיכרון עמוד הבית נכשלה:", e);
  }
}

export { DEFAULT_FILTERS };
