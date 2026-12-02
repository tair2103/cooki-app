// src/lib/useUiSettings.ts
// "ready" becomes true once the display preferences are loaded. Components read their preferences only then.
"use client";

import { useEffect, useState } from "react";
import { ensureHydrated } from "@/lib/uiStore";

export function useUiReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    ensureHydrated().then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return ready;
}
