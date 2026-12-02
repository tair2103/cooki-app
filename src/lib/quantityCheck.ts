// src/lib/quantityCheck.ts
// Quantity check: is there enough of each recipe ingredient in the pantry, not only whether it exists.
// Pure logic (no DB), so it is easy to test.
//
// Principle: mark "partially missing" only when we are sure there is not enough. When a comparison is impossible
// (no quantity in the pantry, different units like cups vs grams, or an unclear amount) we assume there is enough.
import type { Recipe } from "@/lib/types";
import { formatQuantity, parseQuantity } from "@/lib/quantity";
import { haveIngredient, pantryItemMatches, pantryTokens } from "@/lib/pantryCheck";
import { DEFAULT_BASICS, type Basic } from "@/lib/basics";

export type PantryAmount = { name: string; amount: string | null };

export type Assessment =
  | { status: "ok" } // in the pantry (or a basic ingredient), and the amount is enough or cannot be known
  | { status: "missing" } // not found in the pantry
  | { status: "short"; haveText: string; shortBy: string }; // found, but not enough

// Units that can be converted to each other: weight, volume, and tablespoon/teaspoon. Any other unit is compared only with itself.
const FACTORS: Record<string, { family: string; factor: number }> = {
  גרם: { family: "mass", factor: 1 },
  קילו: { family: "mass", factor: 1000 },
  'מ"ל': { family: "volume", factor: 1 },
  ליטר: { family: "volume", factor: 1000 },
  כפית: { family: "spoon", factor: 1 },
  כף: { family: "spoon", factor: 3 },
  "": { family: "count", factor: 1 },
  יחידה: { family: "count", factor: 1 },
};
const factorOf = (unit: string) => FACTORS[unit] ?? { family: `unit:${unit}`, factor: 1 };

// Converts a base amount (grams, ml...) back to text. When a weight or volume is under a kilo or liter, write it in the small unit:
// "700 גרם" and not "0.7 קילו".
function formatBase(base: number, unit: string): string {
  const rounded = Math.round(base * 100) / 100;
  if (unit === "קילו" && rounded < 1000) return `${rounded} גרם`;
  if (unit === "ליטר" && rounded < 1000) return `${rounded} מ"ל`;
  return formatQuantity(base / factorOf(unit).factor, unit);
}

export function assessIngredient(
  ing: { name: string; amount: string },
  pantry: PantryAmount[],
  basics: Basic[] = DEFAULT_BASICS
): Assessment {
  const rows = pantry.filter((p) => pantryItemMatches(ing.name, p.name));

  if (rows.length === 0) {
    // not in the pantry: either a basic ingredient (salt, water...) that we assume is available, or missing
    return haveIngredient(ing.name, pantryTokens(pantry.map((p) => p.name)), basics) ? { status: "ok" } : { status: "missing" };
  }

  const need = parseQuantity(ing.amount ?? "");
  if (!need) return { status: "ok" }; // "a little", "to taste"... nothing to compare

  const needF = factorOf(need.unit);
  const needBase = need.value * needF.factor;

  let haveBase = 0;
  let uncertain = false; // some row has an amount we cannot determine
  for (const row of rows) {
    const have = parseQuantity(row.amount ?? "");
    const f = have ? factorOf(have.unit) : null;
    if (!have || !f || f.family !== needF.family) {
      uncertain = true;
      continue;
    }
    haveBase += have.value * f.factor;
  }

  const EPS = 1e-9;
  if (haveBase + EPS >= needBase) return { status: "ok" };
  if (uncertain) return { status: "ok" }; // the unclear row may hold enough

  return {
    status: "short",
    haveText: formatBase(haveBase, need.unit),
    shortBy: formatBase(needBase - haveBase, need.unit),
  };
}

export function assessRecipe(recipe: Recipe, pantry: PantryAmount[], basics: Basic[] = DEFAULT_BASICS): Assessment[] {
  return recipe.ingredients.map((ing) => assessIngredient(ing, pantry, basics));
}

// A recipe prepared for "add missing": a missing item goes in with the full amount, and a partially missing item only with the missing amount.
export function toShoppingRecipe(recipe: Recipe, assessments: Assessment[]): Recipe {
  return {
    ...recipe,
    ingredients: recipe.ingredients.map((ing, i) => {
      const a = assessments[i];
      if (a.status === "short") return { ...ing, have: false, amount: a.shortBy };
      return { ...ing, have: a.status === "ok" };
    }),
  };
}

// how many ingredients are not covered (fully or partially missing)
export const countMissing = (assessments: Assessment[]) => assessments.filter((a) => a.status !== "ok").length;
