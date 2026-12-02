// src/lib/spaceScope.ts
// The current data "scope": personal (null) or a shared space (uuid).
// Every read or write of pantry / shopping / recipes / folders goes through here, so that what is shown and what is saved
// always belong to the selected space and never mix with other spaces (RLS grants access to all of them, so filtering is required).
// The value is set by SpacesProvider before the screens render, and the screens reload on every space switch.

let current: string | null = null;

export function setCurrentSpace(id: string | null): void {
  current = id;
}

export function currentSpaceId(): string | null {
  return current;
}

// Scopes a query (select / update / delete) to the current scope
export function inScope<T>(query: T): T {
  const q = query as unknown as { eq(c: string, v: string): T; is(c: string, v: null): T };
  return current ? q.eq("space_id", current) : q.is("space_id", null);
}

// Adds space_id to a new row (null = personal)
export function withSpace<T extends object>(row: T): T & { space_id: string | null } {
  return { ...row, space_id: current };
}
