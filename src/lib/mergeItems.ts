// src/lib/mergeItems.ts
// Adds items to an existing list (pantry or shopping): an item that already exists is updated
// by merging quantities, and a new item is added. The logic here is pure, with no DB.
//
// matchGroup = true (pantry): items merge only if both the name and the group (location) match.
// "eggs in the fridge" and "eggs in the cupboard" stay two separate items.
import { sameName } from "@/lib/pantryCheck";
import { mergeQuantities } from "@/lib/quantity";

export type Existing = { id: string; name: string; amount: string | null; group?: string };
export type Incoming = { name: string; amount: string; group?: string };
export type MergePlan = {
  updates: { id: string; amount: string }[];
  inserts: Incoming[];
};

const groupKey = (g?: string | null) => (g ?? "").trim();

// The existing item matching the name (by word stem: "ביצה" = "ביצים"), and in the same group if a group was given
export function findMatch<T extends { name: string; group?: string | null }>(
  list: T[],
  name: string,
  group?: string
): T | undefined {
  return list.find(
    (item) => sameName(item.name, name) && (group === undefined || groupKey(item.group) === groupKey(group))
  );
}

export function planMerge(
  existing: Existing[],
  incoming: Incoming[],
  options: { matchGroup?: boolean } = {}
): MergePlan {
  const amounts = new Map<string, string>();
  const inserts: Incoming[] = [];

  for (const item of incoming) {
    const name = item.name.trim();
    if (!name) continue;
    const group = options.matchGroup ? groupKey(item.group) : undefined;

    const match = findMatch(existing, name, group);
    if (match) {
      const current = amounts.get(match.id) ?? match.amount ?? "";
      amounts.set(match.id, mergeQuantities(current, item.amount));
      continue;
    }

    // the same item appears twice in the request itself
    const duplicate = findMatch(inserts, name, group);
    if (duplicate) {
      duplicate.amount = mergeQuantities(duplicate.amount, item.amount);
      continue;
    }

    inserts.push({ ...item, name });
  }

  return {
    updates: Array.from(amounts, ([id, amount]) => ({ id, amount })),
    inserts,
  };
}
