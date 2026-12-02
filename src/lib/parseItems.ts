// src/lib/parseItems.ts
// Parses free text into a list of items with quantities, using rules (no AI):
//   Example: "2 חלב, קרטון ביצים" -> חלב (2), ביצים (קרטון)
// Parsing is imperfect, so a preview for correction is always shown before adding.
import { numberOf, unitOf } from "@/lib/quantity";

export type ParsedItem = { name: string; amount: string };

// Words that start with "ו" where the "ו" belongs to the word and is not the conjunction "and"
const VAV_WORDS = ["וניל", "ויסקי", "ופלים", "ורד", "ורמוט", "ודקה", "ווטסון"];
const isConjunctionWord = (w: string) => /^ו[א-ת]{2,}$/.test(w) && !VAV_WORDS.includes(w);

// Splits into items on: comma, semicolon, newline, a standalone "ו" ("חלב ו ביצים"),
// or an attached "ו" ("חלב וביצים").
function splitItems(text: string): string[] {
  const result: string[] = [];

  for (const chunk of text.split(/[\n,;،]+/)) {
    for (const part of chunk.split(/\s+ו\s+/)) {
      let current: string[] = [];
      for (const word of part.trim().split(/\s+/).filter(Boolean)) {
        if (isConjunctionWord(word)) {
          if (current.length > 0) result.push(current.join(" "));
          current = [word.slice(1)];
        } else {
          current.push(word);
        }
      }
      if (current.length > 0) result.push(current.join(" "));
    }
  }
  return result.filter((s) => s.trim().length > 0);
}

// Extracts the quantity from an item: at the start ("2 חלב", "קרטון ביצים", "חצי קילו עגבניות")
// or at the end ("חלב 2", "קמח 2 קילו")
function extract(text: string): ParsedItem {
  const tokens = text.split(/\s+/);
  let amount: string[] = [];
  let rest = tokens;

  if (numberOf(tokens[0]) !== null) {
    amount = [tokens[0]];
    rest = tokens.slice(1);
    if (rest.length > 0 && unitOf(rest[0])) {
      amount.push(rest[0]);
      rest = rest.slice(1);
    }
  } else if (unitOf(tokens[0]) && tokens.length > 1) {
    amount = [tokens[0]];
    rest = tokens.slice(1);
  }

  // e.g. "קרטון של ביצים" (a carton of eggs)
  if (amount.length > 0 && rest[0] === "של") rest = rest.slice(1);

  // quantity at the end, only if none was found at the start
  if (amount.length === 0 && rest.length >= 2) {
    const last = rest[rest.length - 1];
    const beforeLast = rest[rest.length - 2];
    if (rest.length >= 3 && numberOf(beforeLast) !== null && unitOf(last)) {
      amount = [beforeLast, last];
      rest = rest.slice(0, -2);
    } else if (numberOf(last) !== null) {
      amount = [last];
      rest = rest.slice(0, -1);
    }
  }

  // no name left: keep the whole text as the name and let the user fix it in the preview
  if (rest.length === 0) return { name: text, amount: "" };
  return { name: rest.join(" "), amount: amount.join(" ") };
}

export function parseItemsText(text: string): ParsedItem[] {
  return splitItems(text).map(extract);
}
