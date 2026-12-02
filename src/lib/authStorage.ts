// src/lib/authStorage.ts
// "Stay signed in" controls how long the login lasts.
//   Checked: the login is kept in the browser even after it is closed.
//   Unchecked: the login lasts only while the browser stays open. Closing it signs the user out, but several tabs can be opened in the same session.
// How: the session is stored in localStorage as usual, plus a session cookie (no expiry date) that the browser deletes when it closes.
// When "stay signed in" is unchecked and the cookie is missing, the stored login is removed and the login screen is shown.

export const REMEMBER_KEY = "cooki_remember";
export const ALIVE_COOKIE = "cooki_alive";

export type KV = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export type AliveMarker = { has(): boolean; set(): void };

// Detects the key where Supabase stores the session (sb-<project>-auth-token)
const isSessionKey = (key: string) => key.endsWith("-auth-token");

export function createAuthStorage(store: KV, alive: AliveMarker): KV {
  const remembered = () => store.getItem(REMEMBER_KEY) === "1";
  return {
    getItem(key) {
      if (!remembered() && !alive.has()) {
        // The browser was closed since the last login: the session has expired
        store.removeItem(key);
        return null;
      }
      return store.getItem(key);
    },
    setItem(key, value) {
      store.setItem(key, value);
      if (!remembered()) alive.set();
    },
    removeItem(key) {
      store.removeItem(key);
      if (isSessionKey(key)) store.removeItem(REMEMBER_KEY); // sign-out: the choice is reset
    },
  };
}

export function setRemember(store: KV, value: boolean): void {
  if (value) store.setItem(REMEMBER_KEY, "1");
  else store.removeItem(REMEMBER_KEY);
}

// ---- Browser implementation (does not run on the server) ----
function browserStore(): KV | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

const browserAlive: AliveMarker = {
  has: () => typeof document !== "undefined" && document.cookie.split("; ").some((c) => c.startsWith(`${ALIVE_COOKIE}=`)),
  set: () => {
    if (typeof document === "undefined") return;
    const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${ALIVE_COOKIE}=1; path=/; SameSite=Lax${secure}`; // no expires: deleted when the browser closes
  },
};

// The storage object passed to Supabase. On the server (no browser) it returns an empty in-memory store.
export function getBrowserAuthStorage(): KV {
  const store = browserStore();
  if (!store) return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  return createAuthStorage(store, browserAlive);
}

export function setRememberPreference(value: boolean): void {
  const store = browserStore();
  if (store) setRemember(store, value);
}
