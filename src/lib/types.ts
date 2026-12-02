// src/lib/types.ts
// Shared recipe types used across the app.

export type Ingredient = {
  name: string;   // ingredient name
  amount: string; // amount as free text, e.g. "4" or "1 tsp"
  have: boolean;  // true = already in the pantry, false = missing and must be bought
};

export type Recipe = {
  title: string;         // dish name
  dish_type: string;     // meal / snack / dessert
  meal_time: string;     // morning / noon / evening (meals only, otherwise empty)
  cuisine: string;       // cuisine, e.g. Italian
  difficulty: string;    // easy / medium / hard
  prep_minutes: number;  // preparation time in minutes
  ingredients: Ingredient[];
  steps: string[];       // preparation steps; the number of steps is the "complexity"
  warnings?: string[];   // warnings from the pantry check (not stored in the DB)
};
