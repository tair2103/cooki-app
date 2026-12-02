// src/app/api/recipes/route.ts
import { GoogleGenAI, Type } from "@google/genai";
import { NextResponse } from "next/server";
import type { Recipe } from "@/lib/types";
import { normalizeFilters, type Filters } from "@/lib/filters";
import { verifyRecipes } from "@/lib/pantryCheck";
import { authenticate, enforceQuota, refundQuota } from "@/lib/serverAuth";
import { MAX_JSON_BODY_BYTES, checkBodySize, sanitizePantryItems } from "@/lib/inputLimits";
import { DEFAULT_BASICS, basicsText, normalizeBasics } from "@/lib/basics";
import { anyRecipeHasForeignScript } from "@/lib/languageCheck";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// In priority order. The quota is counted per model, so when one runs out we move to the next.
const MODELS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash",
];
const ATTEMPT_TIMEOUT_MS = 15000;
// One attempt per model: a model that is overloaded now will usually be overloaded a second later too,
// so it is better to move straight to the next model. Can be raised to 2 if that seems worthwhile.
const ATTEMPTS_PER_MODEL = 1;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- Mock mode: fixed recipes with no Gemini call (uses no quota) ----
// Enabled with USE_MOCK=true in .env.local (then restart npm run dev)
// Note: the mock ignores the filters and always returns the same two recipes.
const MOCK_RECIPES: Recipe[] = [
  {
    title: "שקשוקה קלאסית (דוגמה)",
    dish_type: "ארוחה",
    meal_time: "בוקר",
    cuisine: "ים-תיכוני",
    difficulty: "קל",
    prep_minutes: 25,
    ingredients: [
      { name: "ביצים", amount: "4", have: true },
      { name: "עגבניות מרוסקות", amount: "קופסה", have: true },
      { name: "פפריקה מתוקה", amount: "1 כפית", have: false },
    ],
    steps: [
      "מחממים שמן במחבת ומטגנים בצל עד שקיפות.",
      "מוסיפים עגבניות ופפריקה ומבשלים 10 דקות.",
      "יוצרים גומחות ושוברים לתוכן את הביצים.",
      "מכסים ומבשלים עד שהביצים מוצקות.",
    ],
  },
  {
    title: "עוגיות שוקולד ללא אפייה (דוגמה)",
    dish_type: "קינוח",
    meal_time: "",
    cuisine: "",
    difficulty: "קל",
    prep_minutes: 15,
    ingredients: [
      { name: "ביסקוויטים", amount: "חבילה", have: true },
      { name: "קקאו", amount: "3 כפות", have: true },
      { name: "קוקוס טחון", amount: "חצי כוס", have: false },
    ],
    steps: [
      "שוברים את הביסקוויטים לחתיכות קטנות.",
      "ממיסים קקאו עם מעט מים וסוכר ומערבבים לרוטב.",
      "מערבבים הכל, יוצרים כדורים ומקררים שעה.",
    ],
  },
];

// ---- Definition of the structure we require from Gemini ----
const RECIPES_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      dish_type: { type: Type.STRING },
      meal_time: { type: Type.STRING },
      cuisine: { type: Type.STRING },
      difficulty: { type: Type.STRING },
      prep_minutes: { type: Type.INTEGER },
      ingredients: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            amount: { type: Type.STRING },
            have: { type: Type.BOOLEAN },
          },
          required: ["name", "amount", "have"],
        },
      },
      steps: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: [
      "title",
      "dish_type",
      "meal_time",
      "cuisine",
      "difficulty",
      "prep_minutes",
      "ingredients",
      "steps",
    ],
  },
};

// Turns the filters into Hebrew instruction lines for the prompt.
// Only filters that were set (not "doesn't matter") are included.
function buildFilterLines(f: Filters): string[] {
  const lines: string[] = [];

  if (f.dishType !== "any") {
    lines.push(`סוג המנה: ${f.dishType}.`);
    if (f.dishType === "ארוחה" && f.mealTime !== "any") {
      lines.push(`זמן ביום: ארוחת ${f.mealTime}.`);
    }
  }
  if (f.difficulty !== "any") {
    lines.push(`רמת קושי: ${f.difficulty}.`);
  }
  if (f.maxMinutes !== "any") {
    lines.push(`זמן הכנה כולל של עד ${f.maxMinutes} דקות.`);
  }
  if (f.complexity === "few") {
    lines.push("מספר שלבי ההכנה: לכל היותר 5.");
  } else if (f.complexity === "medium") {
    lines.push("מספר שלבי ההכנה: בין 6 ל-10.");
  } else if (f.complexity === "many") {
    lines.push("מספר שלבי ההכנה: 11 ומעלה, כל שלב קצר וברור.");
  }
  if (f.cuisine !== "any") {
    lines.push(`מטבח: ${f.cuisine}.`);
  }
  if (f.ingredientsMode === "pantry_only") {
    lines.push(
      "להשתמש רק במצרכים שברשימה שלי ובמצרכי הבסיס שציינתי. אסור להוסיף אף מצרך אחר, גם לא פשוט כמו קמח או סוכר. לכל המצרכים have=true."
    );
  } else {
    lines.push(
      "מותר להוסיף עד 3 מצרכים לכל מתכון שאין לי ברשימה. מצרכים כאלה יסומנו have=false."
    );
  }

  return lines;
}

function isOverloaded(error: any) {
  const msg = error?.message || "";
  return msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("high demand");
}

function isQuotaExceeded(error: any) {
  const msg = error?.message || "";
  return msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota");
}

function parseRecipes(text: string): Recipe[] | null {
  try {
    const cleaned = text.replace(/```json|```/g, "").trim();
    const data = JSON.parse(cleaned);
    const list = Array.isArray(data) ? data : data.recipes;
    if (!Array.isArray(list) || list.length === 0) return null;
    return list as Recipe[];
  } catch (e) {
    console.error("JSON.parse נכשל:", e);
    return null;
  }
}

async function tryModel(model: string, prompt: string) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
  try {
    const config: any = {
      maxOutputTokens: 8192,
      responseMimeType: "application/json",
      responseSchema: RECIPES_SCHEMA,
      abortSignal: controller.signal,
    };
    if (model.startsWith("gemini-3")) {
      config.thinkingConfig = { thinkingLevel: "low" };
    }
    return await ai.models.generateContent({ model, contents: prompt, config });
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function POST(request: Request) {
  // Refunds the quota if the action failed because of the AI. Assigned after the quota was used.
  let refund: (() => Promise<void>) | null = null;
  try {
    // First of all: a signed-in user. Without it we do not even read the request body.
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;

    // The request size is checked before reading it
    const tooBig = checkBodySize(request.headers.get("content-length"), MAX_JSON_BODY_BYTES);
    if (tooBig) return NextResponse.json({ error: tooBig.error }, { status: tooBig.status });

    const body = await request.json();
    // The pantry list is cleaned and limited (item count, name length and quantity length)
    const items = sanitizePantryItems(body?.items);
    // Verify that the filters sent by the browser really come from the allowed list
    const filters = normalizeFilters(body?.filters);
    // The user's basic ingredients. Invalid or missing data: use the default. An empty list is valid.
    const basics = normalizeBasics(body?.basics) ?? DEFAULT_BASICS;

    if (!items || items.length === 0) {
      return NextResponse.json(
        { error: "המזווה ריק, הוסיפי מצרכים כדי לקבל המלצות." },
        { status: 400 }
      );
    }

    // The real ingredient names in the pantry, used to check the recipes
    const pantryNames: string[] = items.map((i: any) => String(i?.item_name ?? ""));

    if (process.env.USE_MOCK === "true") {
      console.log("USE_MOCK פעיל: מחזיר מתכוני דוגמה. הפילטרים שהתקבלו:", filters);
      // The sample recipes go through the check too, so the warnings can be seen without using up quota
      return NextResponse.json({
        recipes: verifyRecipes(MOCK_RECIPES, pantryNames, filters.ingredientsMode, basics),
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      console.error("GEMINI_API_KEY חסר - הפעילי מחדש את npm run dev");
      return NextResponse.json({ error: "חסר מפתח AI בשרת." }, { status: 500 });
    }

    // Daily quota: checked only when we really call the AI (not in mock mode)
    const quota = await enforceQuota(auth.supabase, "ai");
    if (!quota.ok) return quota.response;
    refund = () => refundQuota(auth.supabase, quota.reservation);

    const ingredientsList = items
      .map((item: any) => `${item.item_name} (${item.quantity || "ללא כמות מוגדרת"})`)
      .join(", ");

    const filterLines = buildFilterLines(filters)
      .map((line) => `- ${line}`)
      .join("\n");

    const prompt = `יש לי במטבח את המצרכים הבאים: ${ingredientsList}.
${basics.length > 0 ? `אפשר להניח שיש לי רק את מצרכי הבסיס האלה: ${basicsText(basics)}.` : "אל תניח שיש לי שום מצרך נוסף מעבר לרשימה: גם מלח, שמן ומים צריכים להופיע ברשימה כדי להיחשב שיש לי."}
הצע 3 מתכונים יצירתיים ופרקטיים לפי ההגדרות הבאות:
${filterLines}

מבנה כל מתכון:
- dish_type: אחד מהערכים "ארוחה", "נשנוש", "קינוח".
- meal_time: "בוקר", "צהריים" או "ערב" רק אם dish_type הוא "ארוחה". אחרת מחרוזת ריקה.
- cuisine: שם המטבח בעברית, או מחרוזת ריקה אם אין מטבח מסוים.
- difficulty: אחד מהערכים "קל", "בינוני", "מורכב".
- prep_minutes: זמן הכנה כולל בדקות, מספר שלם.
- ingredients: כל המצרכים של המתכון, כל אחד עם have=true אם הוא ברשימה שלי (או מצרך בסיס), אחרת have=false.
- steps: שלבי הכנה קצרים וברורים, כל שלב במחרוזת נפרדת.
כתוב בעברית תקנית ובדוק את האיות.
כל הטקסט חייב להיות בעברית בלבד: בלי מילים בערבית או בכל שפה אחרת (מותר שם מותג באנגלית).`;

    const requestStartedAt = Date.now();
    let sawOverload = false;
    let sawQuota = false;
    let sawWrongLanguage = false;

    for (const model of MODELS) {
      for (let attempt = 1; attempt <= ATTEMPTS_PER_MODEL; attempt++) {
        const startedAt = Date.now();
        try {
          const response = await tryModel(model, prompt);
          console.log(`⏱ ${model}: ענה אחרי ${Date.now() - startedAt}ms`);

          if (response.text) {
            const recipes = parseRecipes(response.text);
            if (recipes && anyRecipeHasForeignScript(recipes)) {
              // Slipped into another language mid-text: do not show it, try again
              sawWrongLanguage = true;
              console.error(`${model}: נמצאו תווים בשפה אחרת בתשובה (ניסיון ${attempt}), מנסים שוב`);
              continue;
            }
            if (recipes) {
              console.log(
                `OK: ${model} (ניסיון ${attempt}), ${recipes.length} מתכונים, סה"כ ${Date.now() - requestStartedAt}ms`
              );
              // We do not trust the model's "have" flag: we check against the real pantry
              const checked = verifyRecipes(recipes, pantryNames, filters.ingredientsMode, basics);
              return NextResponse.json({ recipes: checked });
            }
            console.error(`${model}: התשובה לא JSON תקין, עוברים למודל הבא`);
          } else {
            console.error(
              `${model}: תשובה ריקה, finishReason =`,
              response.candidates?.[0]?.finishReason
            );
          }
          break;
        } catch (error: any) {
          const timedOut = error?.name === "AbortError";
          console.log(`⏱ ${model}: נכשל אחרי ${Date.now() - startedAt}ms`);

          if (isQuotaExceeded(error)) {
            sawQuota = true;
            console.error(`${model}: חריגה ממכסה (429), עוברים למודל הבא`);
            break;
          }

          console.error(
            `${model} נכשל (ניסיון ${attempt}):`,
            timedOut ? `timeout אחרי ${ATTEMPT_TIMEOUT_MS / 1000} שניות` : error?.message || error
          );

          if (isOverloaded(error)) {
            sawOverload = true;
            if (attempt < ATTEMPTS_PER_MODEL) {
              await sleep(1500);
              continue;
            }
          } else if (timedOut) {
            sawOverload = true;
          }
          break;
        }
      }
    }

    // From here on every path is a failure, so the quota is refunded
    await refund();

    if (sawQuota && !sawOverload) {
      return NextResponse.json(
        { error: "הגענו למכסה היומית החינמית של ה-AI. נסי שוב מחר, או הפעילי חיוב ב-Google AI Studio." },
        { status: 429 }
      );
    }
    if (sawOverload) {
      return NextResponse.json(
        { error: "שרתי ה-AI עמוסים כרגע. נסי שוב בעוד כמה שניות." },
        { status: 503 }
      );
    }
    if (sawWrongLanguage) {
      return NextResponse.json(
        { error: "ה-AI החזיר טקסט עם מילים בשפה אחרת. נסי שוב." },
        { status: 502 }
      );
    }
    return NextResponse.json(
      { error: "לא התקבלה תשובה תקינה מהמודל. בדקי את הטרמינל." },
      { status: 500 }
    );
  } catch (error: any) {
    await refund?.();
    console.error("Route error:", error);
    return NextResponse.json({ error: "שגיאה בשרת. בדקי את הטרמינל." }, { status: 500 });
  }
}
