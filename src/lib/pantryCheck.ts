// src/lib/pantryCheck.ts
// Checks recipes against the real pantry, in code and not by what the AI claims.
// The AI suggests recipes, but the server decides for each ingredient whether it is really in the pantry (or a basic ingredient).
import type { Recipe } from "@/lib/types";
import { DEFAULT_BASICS, type Basic } from "@/lib/basics";

// The basic ingredients (assumed to be at home) are per user: lib/basics.ts. Here they are only used for the check.
export type { Basic };
export const BASIC_INGREDIENTS = DEFAULT_BASICS; // legacy name, for anyone still importing it

// ---- Normalizing Hebrew names ----

// Strips plural and feminine endings so that "ביצים" and "ביצה" look the same,
// and also "עגבניות" and "עגבניה". Nothing is stripped if fewer than three letters would remain.
function stem(word: string): string {
  for (const suffix of ["ות", "ים", "ה"]) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) {
      return word.slice(0, -suffix.length);
    }
  }
  return word;
}

export function tokens(text: string): string[] {
  return text
    .replace(/[֑-ׇ]/g, "") // niqqud and cantillation marks
    .toLowerCase()
    .replace(/[^א-תa-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map(stem);
}

const isSubset = (small: string[], big: string[]) =>
  small.length > 0 && small.every((t) => big.includes(t));

// Two names are the same ingredient if their word sets are identical (after stripping plurals):
// "ביצה" = "ביצים", but "שמן" differs from "שמן זית". Used to merge duplicate items.
export function sameName(a: string, b: string): boolean {
  const ta = tokens(a);
  const tb = tokens(b);
  return ta.length > 0 && ta.length === tb.length && isSubset(ta, tb);
}

// A recipe ingredient matches a pantry item if the words of one of them are contained in the other.
// "עגבניות שרי" matches "עגבניות", and "שמן זית" matches "שמן".
function inPantry(ingredient: string[], pantry: string[][]): boolean {
  return pantry.some((p) => isSubset(p, ingredient) || isSubset(ingredient, p));
}

function isBasic(ingredient: string[], basics: Basic[]): boolean {
  return basics.some((b) => {
    const bt = tokens(b.name);
    return b.exact
      ? bt.length === ingredient.length && isSubset(bt, ingredient)
      : isSubset(bt, ingredient);
  });
}

// Whether a pantry item is this ingredient (same matching rule as haveIngredient, but for a single item).
// Used by the quantity check: we need to know which pantry rows belong to the ingredient.
export function pantryItemMatches(ingredientName: string, pantryName: string): boolean {
  const t = tokens(ingredientName);
  const p = tokens(pantryName);
  return t.length > 0 && p.length > 0 && (isSubset(p, t) || isSubset(t, p));
}

// A word list for each pantry item, ready for the checks
export const pantryTokens = (names: string[]) => names.map(tokens).filter((t) => t.length > 0);

// Whether an ingredient is at home: in the pantry, or a basic ingredient. The single rule for the whole app
// (both in recipe generation and in the recipe book).
export function haveIngredient(name: string, pantry: string[][], basics: Basic[] = DEFAULT_BASICS): boolean {
  const t = tokens(name);
  return t.length > 0 && (inPantry(t, pantry) || isBasic(t, basics));
}

// The ingredient is "at home" only because of the basics list (not in the pantry). Used for the "basic" label on a recipe.
export function isBasicOnly(name: string, pantryNames: string[], basics: Basic[]): boolean {
  const t = tokens(name);
  if (t.length === 0) return false;
  return !inPantry(t, pantryTokens(pantryNames)) && isBasic(t, basics);
}

const MAX_MISSING_WITH_SHOPPING = 3; // matches the prompt: at most 3 missing ingredients per recipe

// Goes over all recipes: sets have for each ingredient according to the pantry, and adds warnings.
export function verifyRecipes(
  recipes: Recipe[],
  pantryNames: string[],
  ingredientsMode: string,
  basics: Basic[] = DEFAULT_BASICS
): Recipe[] {
  const pantry = pantryTokens(pantryNames);

  return recipes.map((recipe) => {
    let corrections = 0;

    const ingredients = recipe.ingredients.map((ing) => {
      const have = haveIngredient(ing.name, pantry, basics);
      if (have !== ing.have) corrections++;
      return { ...ing, have };
    });

    if (corrections > 0) {
      console.log(`🔎 "${recipe.title}": תוקנו ${corrections} סימוני have לפי המזווה`);
    }

    const missing = ingredients.filter((i) => !i.have && i.name.trim()).map((i) => i.name);
    const warnings: string[] = [];

    if (ingredientsMode === "pantry_only" && missing.length > 0) {
      warnings.push(`ביקשת רק ממה שיש במזווה, אבל המתכון כולל מצרכים שלא נמצאו אצלך: ${missing.join(", ")}.`);
    } else if (ingredientsMode !== "pantry_only" && missing.length > MAX_MISSING_WITH_SHOPPING) {
      warnings.push(`חסרים ${missing.length} מצרכים: ${missing.join(", ")}.`);
    }

    return { ...recipe, ingredients, warnings };
  });
}
