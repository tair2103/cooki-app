// src/lib/filters.ts
// All recipe-generation filters in one place.
// The page uses these lists to render the selection boxes,
// and the server uses the same lists to verify the incoming values.

export type Option = { value: string; label: string };

export const ANY = "any"; // "doesn't matter"

export const DISH_TYPES: Option[] = [
  { value: ANY, label: "לא משנה" },
  { value: "ארוחה", label: "ארוחה" },
  { value: "נשנוש", label: "נשנוש" },
  { value: "קינוח", label: "קינוח" },
];

// relevant only when the dish type is "meal"
export const MEAL_TIMES: Option[] = [
  { value: ANY, label: "לא משנה" },
  { value: "בוקר", label: "בוקר" },
  { value: "צהריים", label: "צהריים" },
  { value: "ערב", label: "ערב" },
];

export const DIFFICULTIES: Option[] = [
  { value: ANY, label: "לא משנה" },
  { value: "קל", label: "קל" },
  { value: "בינוני", label: "בינוני" },
  { value: "מורכב", label: "מורכב" },
];

// maximum preparation time in minutes
export const MAX_MINUTES: Option[] = [
  { value: ANY, label: "לא משנה" },
  { value: "15", label: "עד 15 דקות" },
  { value: "30", label: "עד 30 דקות" },
  { value: "60", label: "עד שעה" },
];

// complexity = number of preparation steps
export const COMPLEXITIES: Option[] = [
  { value: ANY, label: "לא משנה" },
  { value: "few", label: "מעט שלבים (עד 5)" },
  { value: "medium", label: "בינוני (6 עד 10 שלבים)" },
  { value: "many", label: "הרבה שלבים (11 ומעלה)" },
];

export const INGREDIENT_MODES: Option[] = [
  { value: "pantry_only", label: "רק ממה שיש במזווה" },
  { value: "allow_shopping", label: "מותר להשלים בקניות" },
];

export const CUISINES: Option[] = [
  { value: ANY, label: "ללא העדפה" },
  { value: "איטלקי", label: "איטלקי" },
  { value: "אסייתי", label: "אסייתי" },
  { value: "ים-תיכוני", label: "ים-תיכוני" },
  { value: "מקסיקני", label: "מקסיקני" },
  { value: "ישראלי", label: "ישראלי" },
  { value: "הודי", label: "הודי" },
];

export type Filters = {
  dishType: string;
  mealTime: string;
  difficulty: string;
  maxMinutes: string;
  complexity: string;
  ingredientsMode: string;
  cuisine: string;
};

export const DEFAULT_FILTERS: Filters = {
  dishType: ANY,
  mealTime: ANY,
  difficulty: ANY,
  maxMinutes: ANY,
  complexity: ANY,
  ingredientsMode: "pantry_only",
  cuisine: ANY,
};

// Checks that the value is in the allowed list, otherwise returns the default.
function pick(options: Option[], value: unknown, fallback: string): string {
  return typeof value === "string" && options.some((o) => o.value === value)
    ? value
    : fallback;
}

// The server calls this on whatever arrived from the browser,
// so that text we did not write never reaches the prompt.
export function normalizeFilters(raw: any): Filters {
  const dishType = pick(DISH_TYPES, raw?.dishType, ANY);
  return {
    dishType,
    // meal time is kept only if the dish type is a meal
    mealTime: dishType === "ארוחה" ? pick(MEAL_TIMES, raw?.mealTime, ANY) : ANY,
    difficulty: pick(DIFFICULTIES, raw?.difficulty, ANY),
    maxMinutes: pick(MAX_MINUTES, raw?.maxMinutes, ANY),
    complexity: pick(COMPLEXITIES, raw?.complexity, ANY),
    ingredientsMode: pick(INGREDIENT_MODES, raw?.ingredientsMode, "pantry_only"),
    cuisine: pick(CUISINES, raw?.cuisine, ANY),
  };
}
