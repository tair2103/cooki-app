// src/lib/useBasics.ts
// Loads and saves the signed-in user's basics list (user_settings table).
// If loading failed or no list was set yet, the default is used.
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { DEFAULT_BASICS, normalizeBasics, type Basic } from "@/lib/basics";

export function useBasics() {
  const [basics, setBasics] = useState<Basic[]>(DEFAULT_BASICS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.from("user_settings").select("basics").maybeSingle();
      if (cancelled) return;
      if (error) {
        console.error("טעינת מוצרי הבסיס נכשלה (ברירת מחדל בשימוש):", error);
      } else {
        const list = normalizeBasics(data?.basics);
        if (list) setBasics(list);
      }
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // list = null resets to the default. The screen updates only after the save succeeded. Returns an error message or null.
  async function save(list: Basic[] | null): Promise<string | null> {
    const normalized = list === null ? null : normalizeBasics(list);
    const { error } = await supabase
      .from("user_settings")
      .upsert({ basics: normalized, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) {
      console.error("שמירת מוצרי הבסיס נכשלה:", error);
      return error.code === "42P01" ? "צריך להריץ את 11_user_settings.sql ב-Supabase." : "השמירה נכשלה. אפשר לנסות שוב.";
    }
    setBasics(normalized ?? DEFAULT_BASICS);
    return null;
  }

  return { basics, loaded, save };
}
