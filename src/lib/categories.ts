// src/lib/categories.ts
// Supermarket categories: name, icon and keywords for fast matching (no AI).
// The order of CATEGORIES is the matching order: the first category whose keyword
// appears in the item name wins, so specific ones (canned goods) come before general ones (produce).
// This is not the display order. The display order (DEFAULT_ORDER) is separate and the user can change it.

export const OTHER = "אחר";

export type Category = { name: string; emoji: string; keywords: string[] };

export const CATEGORIES: Category[] = [
  {
    name: "שימורים",
    emoji: "🥫",
    keywords: ["שימור", "מרוסק", "קופסה", "קופסת", "טונה", "תירס", "זיתים", "מחית עגבניות", "רסק"],
  },
  {
    name: "חלבי וביצים",
    emoji: "🥛",
    keywords: ["חלב", "גבינה", "גבינת", "שמנת", "יוגורט", "קוטג", "חמאה", "ביצים", "ביצה", "לבנה", "מוצרלה", "פרמזן", "מרגרינה"],
  },
  {
    name: "בשר ודגים",
    emoji: "🥩",
    keywords: ["עוף", "חזה", "שניצל", "בשר", "בקר", "נקניק", "סלמון", "דג", "המבורגר", "כבד", "הודו", "כרעיים"],
  },
  {
    name: "שמנים, רטבים ותבלינים",
    emoji: "🧂",
    keywords: ["שמן", "חומץ", "רוטב", "קטשופ", "מיונז", "חרדל", "טחינה", "סילאן", "דבש", "סויה", "מלח", "פלפל שחור", "פפריקה", "כמון", "קינמון", "כורכום", "אורגנו", "תבלין", "פלפל חריף"],
  },
  {
    name: "ירקות ופירות",
    emoji: "🥕",
    keywords: ["עגבני", "מלפפון", "בצל", "שום", "גזר", "תפוח", "בטטה", "תפו\"א", "תפוחי אדמה", "פלפל", "חציל", "קישוא", "בננה", "לימון", "כרוב", "חסה", "פטרוזילי", "כוסברה", "נענע", "שמיר", "פטריות", "אבוקדו", "תות", "ענבים", "תפוז", "עלים", "פירות", "ירקות"],
  },
  {
    name: "לחם ומאפים",
    emoji: "🍞",
    keywords: ["לחם", "פיתה", "לחמני", "בגט", "טורטייה", "חלה", "בצק", "פתיבר", "ביסקוויט", "קרקר"],
  },
  {
    name: "יבשים ואפייה",
    emoji: "🌾",
    keywords: ["קמח", "סוכר", "פסטה", "אורז", "קוסקוס", "שמרים", "אבקת אפייה", "קקאו", "שוקולד", "קורנפלור", "עדשים", "שיבולת", "קוקוס", "אגוזים", "שקדים", "פירורי", "בורגול", "קטניות", "חומוס", "גרגרי"],
  },
  {
    name: "שתייה",
    emoji: "🥤",
    keywords: ["מים", "מיץ", "קפה", "תה", "יין", "בירה", "משקה"],
  },
];

// All names in the default display order (dairy, produce, meat... then the rest).
export const DEFAULT_ORDER: string[] = [
  "חלבי וביצים",
  "ירקות ופירות",
  "בשר ודגים",
  "לחם ומאפים",
  "שימורים",
  "יבשים ואפייה",
  "שמנים, רטבים ותבלינים",
  "שתייה",
  OTHER,
];

export const CATEGORY_NAMES: string[] = DEFAULT_ORDER;

const EMOJI: Record<string, string> = {
  ...Object.fromEntries(CATEGORIES.map((c) => [c.name, c.emoji])),
  [OTHER]: "🛒",
};

export function getEmoji(category: string): string {
  return EMOJI[category] ?? EMOJI[OTHER];
}

// Dictionary-only categorization. An unknown item gets "other".
export function categorize(name: string): string {
  const text = name.trim();
  for (const cat of CATEGORIES) {
    if (cat.keywords.some((k) => text.includes(k))) return cat.name;
  }
  return OTHER;
}
