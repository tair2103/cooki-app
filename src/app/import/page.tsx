// src/app/import/page.tsx  ->  URL: /import
// Import a recipe from a link, text or video: enter it, review an editable preview, and only then save to the book.
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { dbErrorMessage, takeDbMessage } from "@/lib/dbErrors";
import { inScope, withSpace } from "@/lib/spaceScope";
import type { Recipe } from "@/lib/types";
import { haveIngredient, pantryTokens } from "@/lib/pantryCheck";
import { useBasics } from "@/lib/useBasics";
import { authedFetch } from "@/lib/apiFetch";
import { MAX_VIDEO_BYTES, VIDEO_TYPES, parseYoutubeUrl } from "@/lib/recipeImport";
import RecipeEditor from "@/components/RecipeEditor";

type Source = "url" | "text" | "video";
type Folder = { id: string; name: string };

const METHOD_NOTE: Record<string, string> = {
  structured: "המתכון נקרא מהמבנה המובנה של הדף (הכי מדויק).",
  page_text: "לא נמצא מבנה מובנה בדף, אז המתכון חולץ מהטקסט שלו. כדאי לעבור על הפרטים.",
  pasted_text: "המתכון חולץ מהטקסט שהדבקת. כדאי לעבור על הפרטים.",
  video: "המתכון חולץ מהסרטון (מה שנאמר ונראה בו). כדאי לעבור על הפרטים.",
  video_text: "המתכון חולץ מהסרטון ומהתיאור, והשניים הותאמו זה לזה.",
  mock: "מצב דוגמה (USE_MOCK): זה מתכון קבוע ולא מה שהזנת.",
};

// Sites whose videos cannot be read from a link. These are redirected to the file-upload option.
const SOCIAL_HOSTS = ["tiktok.com", "instagram.com", "facebook.com", "fb.watch", "fb.com", "vm.tiktok.com"];
function isSocialLink(raw: string): boolean {
  try {
    const host = new URL(raw.trim()).hostname.toLowerCase();
    return SOCIAL_HOSTS.some((h) => host === h || host.endsWith("." + h));
  } catch {
    return false;
  }
}
const isHttpUrl = (raw: string) => /^https?:\/\//i.test(raw.trim());

const fieldStyle = { width: "100%", boxSizing: "border-box", padding: "0.6rem", border: "1px solid #ccc", borderRadius: "6px", fontSize: "1rem", fontFamily: "inherit" } as const;

export default function ImportRecipe() {
  const [source, setSource] = useState<Source>("url");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  // Video tab: a file or a YouTube link, an optional description, and a source link (stored only, not analyzed)
  const [file, setFile] = useState<File | null>(null);
  const [youtube, setYoutube] = useState("");
  const [description, setDescription] = useState("");
  const [originalLink, setOriginalLink] = useState("");
  const [hint, setHint] = useState("");
  const [dragOver, setDragOver] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Recipe | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [method, setMethod] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [pantryNames, setPantryNames] = useState<string[] | null>(null);
  const { basics } = useBasics();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [folderId, setFolderId] = useState("");

  // The pantry (to mark "have / missing") and the folders (to choose from when saving). If either fails to load, it is simply not shown.
  useEffect(() => {
    (async () => {
      const pan = await inScope(supabase.from("pantry_items").select("item_name"));
      if (!pan.error) setPantryNames((pan.data ?? []).map((r: any) => String(r.item_name)));
      const fol = await inScope(supabase.from("recipe_folders").select("id, name")).order("created_at", { ascending: true });
      if (!fol.error) setFolders((fol.data ?? []) as Folder[]);
    })();
  }, []);

  // /import?url=... and /import?text=... prefill the fields (for sharing, later). Import is not run automatically:
  // an import uses AI quota, so a link must not trigger it without the user clicking.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qUrl = (params.get("url") ?? "").trim().slice(0, 2000);
    const qText = (params.get("text") ?? "").trim().slice(0, 15000);
    if (qUrl) {
      if (parseYoutubeUrl(qUrl)) {
        setSource("video");
        setYoutube(qUrl);
        if (qText) setDescription(qText);
      } else if (isSocialLink(qUrl)) {
        setSource("video");
        setOriginalLink(qUrl);
        if (qText) setDescription(qText);
        setHint("קיבלתי קישור לסרטון. את הסרטון עצמו אי אפשר לקרוא מהקישור: אפשר להעלות אותו כקובץ, ולהדביק בתיאור את הכיתוב שלו.");
      } else if (isHttpUrl(qUrl)) {
        setSource("url");
        setUrl(qUrl);
      }
    } else if (qText) {
      setSource("text");
      setText(qText);
    }
  }, []);

  const canImport =
    !isLoading &&
    (source === "url" ? url.trim().length > 0 : source === "text" ? text.trim().length > 0 : !!file || youtube.trim().length > 0);

  function onPickFile(f: File | null) {
    setError("");
    if (!f) {
      setFile(null);
      return;
    }
    if (!VIDEO_TYPES.includes(f.type)) {
      setError("סוג הקובץ לא נתמך. אפשר להעלות mp4, mov או webm.");
      return;
    }
    if (f.size > MAX_VIDEO_BYTES) {
      setError(`הסרטון גדול מדי (${(f.size / 1048576).toFixed(0)}MB). המגבלה היא ${MAX_VIDEO_BYTES / 1048576}MB.`);
      return;
    }
    setFile(f);
    setYoutube("");
  }

  async function runImport() {
    setError("");
    setSavedMsg("");

    // Social-network link in the link tab: redirect to the video tab instead of trying to read a page that cannot be read
    if (source === "url" && isSocialLink(url)) {
      setSource("video");
      setOriginalLink(url.trim());
      setUrl("");
      setHint("את הסרטון עצמו אי אפשר לקרוא מקישור של טיקטוק, אינסטגרם או פייסבוק. אפשר להעלות אותו כקובץ ולהדביק את הכיתוב שלו בתיאור.");
      return;
    }
    if (source === "video" && !file && youtube.trim() && !parseYoutubeUrl(youtube)) {
      setError("זה לא נראה כמו קישור לסרטון ביוטיוב. לסרטונים מרשתות אחרות צריך להעלות קובץ.");
      return;
    }

    setIsLoading(true);
    setDraft(null);
    setNotes([]);
    setHint("");
    try {
      let init: RequestInit;
      if (source === "video") {
        // A file requires FormData (not JSON). The browser sets the Content-Type itself.
        const form = new FormData();
        if (file) form.append("file", file);
        else form.append("youtube", youtube.trim());
        if (description.trim()) form.append("text", description.trim());
        init = { method: "POST", body: form, signal: AbortSignal.timeout(210000) };
      } else {
        init = {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(source === "url" ? { url: url.trim() } : { text: text.trim() }),
          signal: AbortSignal.timeout(90000), // several models in a row can take a while
        };
      }

      const response = await authedFetch("/api/import-recipe", init);
      const raw = await response.text();
      const data = raw ? JSON.parse(raw) : {};
      if (data.recipe) {
        setDraft(data.recipe as Recipe);
        setNotes(Array.isArray(data.notes) ? data.notes : []);
        // Source link: what the user entered (if it is http/https), otherwise what the server detected
        setSourceUrl(source === "video" && originalLink.trim() && isHttpUrl(originalLink) ? originalLink.trim() : data.source ?? null);
        setMethod(data.method ?? "");
      } else {
        setError(data.error || "התקבלה תשובה ריקה מהשרת.");
      }
    } catch (err: any) {
      console.error("import error:", err);
      setError(`שגיאה: ${err?.message || "תקלת תקשורת מול השרת"}`);
    } finally {
      setIsLoading(false);
    }
  }

  async function save() {
    if (!draft) return;
    const ingredients = draft.ingredients.filter((i) => i.name.trim());
    const steps = draft.steps.map((s) => s.trim()).filter(Boolean);
    if (!draft.title.trim() || ingredients.length === 0 || steps.length === 0) {
      setError("צריך שם, לפחות מצרך אחד ולפחות שלב אחד.");
      return;
    }

    setIsSaving(true);
    setError("");
    const pantry = pantryTokens(pantryNames ?? []);
    const { error: dbError } = await supabase.from("recipes").insert([
      withSpace({
        title: draft.title.trim(),
        dish_type: draft.dish_type,
        meal_time: draft.dish_type === "ארוחה" ? draft.meal_time : "",
        cuisine: draft.cuisine.trim(),
        difficulty: draft.difficulty,
        prep_minutes: draft.prep_minutes,
        // `have` is saved according to the current pantry. The recipe book re-checks it on every load.
        ingredients: ingredients.map((i) => ({ name: i.name.trim(), amount: i.amount.trim(), have: haveIngredient(i.name, pantry, basics) })),
        steps,
        folder_id: folderId || null,
        source_url: sourceUrl,
      }),
    ]);
    setIsSaving(false);

    if (dbError) {
      console.error("import save error:", dbError);
      setError(dbErrorMessage(dbError, "recipes", "השמירה נכשלה. אפשר לנסות שוב."));
      return;
    }
    setSavedMsg(`"${draft.title.trim()}" נשמר בספר המתכונים ✓`);
    setDraft(null);
    setNotes([]);
    setUrl("");
    setText("");
    setFile(null);
    setYoutube("");
    setDescription("");
    setOriginalLink("");
  }

  const tab = (value: Source, label: string) => (
    <button
      onClick={() => setSource(value)}
      style={{ padding: "0.45rem 1rem", border: "1px solid " + (source === value ? "#6366f1" : "#d1d5db"), backgroundColor: source === value ? "#6366f1" : "white", color: source === value ? "white" : "#111827", borderRadius: "999px", cursor: "pointer" }}
    >
      {label}
    </button>
  );

  return (
    <main style={{ padding: "2rem", direction: "rtl", fontFamily: "sans-serif", maxWidth: "700px", margin: "0 auto" }}>
      <Link href="/" style={{ color: "#3b82f6" }}>
        ← חזרה למזווה
      </Link>
      <Link href="/recipes" style={{ color: "#3b82f6", marginInlineStart: "1.5rem" }}>
        📖 ספר המתכונים
      </Link>

      <h1>ייבוא מתכון</h1>
      <p style={{ color: "#6b7280", marginTop: 0 }}>
        קישור לדף מתכון, טקסט, או סרטון. תראי את המתכון לפני השמירה ותוכלי לתקן כל פרט.
      </p>

      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.75rem", flexWrap: "wrap" }}>
        {tab("url", "🔗 קישור")}
        {tab("text", "📝 טקסט")}
        {tab("video", "🎬 סרטון")}
      </div>

      {hint && (
        <p style={{ margin: "0 0 0.75rem", padding: "0.8rem", backgroundColor: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "8px", color: "#1e40af" }}>{hint}</p>
      )}

      {source === "url" && (
        <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={2000} placeholder="https://..." dir="ltr" aria-label="קישור למתכון" style={fieldStyle} />
      )}

      {source === "text" && (
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="הדביקי כאן את המתכון: שם, מצרכים והוראות הכנה" rows={8} maxLength={15000} aria-label="טקסט המתכון" style={fieldStyle} />
      )}

      {source === "video" && (
        <div>
          {/* File picker area: the whole frame is clickable, and a file can also be dragged into it */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              onPickFile(e.dataTransfer.files?.[0] ?? null);
            }}
            style={{
              position: "relative",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "0.3rem",
              padding: "1.1rem",
              border: "2px dashed " + (dragOver || file ? "#6366f1" : "#9ca3af"),
              borderRadius: "10px",
              backgroundColor: dragOver ? "#eef2ff" : file ? "#f5f7ff" : "#f9fafb",
              cursor: "pointer",
              textAlign: "center",
            }}
          >
            {/* The input itself is visually hidden but stays accessible to keyboards and screen readers */}
            <input
              type="file"
              accept="video/*"
              onChange={(e) => {
                onPickFile(e.target.files?.[0] ?? null);
                e.target.value = ""; // so the same file can be picked again after it was removed
              }}
              aria-label="בחירת קובץ סרטון"
              style={{ position: "absolute", width: 1, height: 1, opacity: 0, overflow: "hidden" }}
            />
            <span style={{ fontSize: "1.6rem" }}>{file ? "🎞️" : "📁"}</span>
            <span style={{ padding: "0.4rem 1.1rem", backgroundColor: "#6366f1", color: "white", borderRadius: "6px", fontWeight: "bold" }}>
              {file ? "החלפת סרטון" : "בחירת קובץ סרטון"}
            </span>
            <span style={{ fontSize: "0.85rem", color: "#6b7280" }}>
              {file ? `${file.name} (${(file.size / 1048576).toFixed(1)}MB)` : `או לגרור לכאן (mp4, mov, webm, עד ${MAX_VIDEO_BYTES / 1048576}MB)`}
            </span>
          </label>
          {file && (
            <button onClick={() => setFile(null)} style={{ marginTop: "0.3rem", border: "none", background: "none", color: "#ef4444", cursor: "pointer" }}>
              הסר את הקובץ
            </button>
          )}

          <label style={{ display: "block", fontSize: "0.92rem", margin: "0.9rem 0 0.25rem" }}>או קישור לסרטון ביוטיוב</label>
          <input
            type="url"
            value={youtube}
            maxLength={2000}
            onChange={(e) => {
              setYoutube(e.target.value);
              if (e.target.value) setFile(null);
            }}
            disabled={!!file}
            placeholder="https://www.youtube.com/watch?v=..."
            dir="ltr"
            aria-label="קישור ליוטיוב"
            style={{ ...fieldStyle, backgroundColor: file ? "#f3f4f6" : "white" }}
          />

          <label style={{ display: "block", fontSize: "0.92rem", margin: "0.9rem 0 0.25rem" }}>
            תיאור או כיתוב של הסרטון (מומלץ, אם יש מתכון כתוב)
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="הדביקי כאן את הכיתוב או התיאור. ה-AI יתאים בינו לבין הסרטון, ואם יש הבדלים הוא יציין אותם."
            rows={5}
            maxLength={15000}
            aria-label="תיאור הסרטון"
            style={fieldStyle}
          />

          <label style={{ display: "block", fontSize: "0.92rem", margin: "0.9rem 0 0.25rem" }}>
            קישור לסרטון המקורי (אופציונלי, נשמר רק כדי שתוכלי לחזור אליו)
          </label>
          <input type="url" value={originalLink} onChange={(e) => setOriginalLink(e.target.value)} maxLength={2000} placeholder="https://www.tiktok.com/..." dir="ltr" aria-label="קישור למקור" style={fieldStyle} />
          <p style={{ margin: "0.6rem 0 0", fontSize: "0.82rem", color: "#6b7280" }}>
            הסרטון נשלח ל-Google לעיבוד ונמחק משם מיד אחרי הניתוח. כדאי לוודא בתנאי השימוש של ה-API שהם מתאימים לסרטון שאת מעלה.
          </p>
        </div>
      )}

      <button
        onClick={runImport}
        disabled={!canImport}
        style={{ marginTop: "0.75rem", padding: "0.6rem 1.4rem", backgroundColor: canImport ? "#6366f1" : "#9ca3af", color: "white", border: "none", borderRadius: "6px", fontWeight: "bold", cursor: canImport ? "pointer" : "not-allowed" }}
      >
        {isLoading ? (source === "video" ? "מנתח את הסרטון (עד כמה דקות)..." : "קורא את המתכון...") : "ייבא"}
      </button>

      {error && (
        <p style={{ marginTop: "1rem", padding: "0.9rem", backgroundColor: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", color: "#991b1b" }}>{error}</p>
      )}
      {savedMsg && (
        <p style={{ marginTop: "1rem", padding: "0.9rem", backgroundColor: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: "8px", color: "#065f46" }}>
          {savedMsg} <Link href="/recipes" style={{ color: "#047857", fontWeight: "bold" }}>לספר המתכונים</Link>
        </p>
      )}

      {draft && (
        <section style={{ marginTop: "1.5rem", padding: "1.25rem", backgroundColor: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: "8px" }}>
          <p style={{ marginTop: 0, color: "#92400e", fontSize: "0.92rem" }}>
            {METHOD_NOTE[method] ?? ""} זו תצוגה מקדימה, עוד לא נשמר כלום.
          </p>

          {/* Differences or uncertainties the AI found between the video and the description */}
          {notes.length > 0 && (
            <div style={{ margin: "0 0 1rem", padding: "0.8rem 1rem", backgroundColor: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px" }}>
              <strong style={{ color: "#92400e" }}>⚠️ כדאי לבדוק:</strong>
              <ul style={{ margin: "0.4rem 0 0", paddingInlineStart: "1.25rem", color: "#78350f", fontSize: "0.92rem" }}>
                {notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}

          {sourceUrl && (
            <p dir="ltr" style={{ margin: "0 0 0.75rem", fontSize: "0.85rem", color: "#6b7280", wordBreak: "break-all", textAlign: "right" }}>
              מקור: {sourceUrl}
            </p>
          )}

          <RecipeEditor value={draft} onChange={setDraft} pantryNames={pantryNames} basics={basics} />

          <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap", marginTop: "1.25rem" }}>
            {folders.length > 0 && (
              <label style={{ fontSize: "0.92rem" }}>
                תיקייה:{" "}
                <select value={folderId} onChange={(e) => setFolderId(e.target.value)} style={{ padding: "0.35rem", border: "1px solid #d1d5db", borderRadius: "4px", backgroundColor: "white" }}>
                  <option value="">ללא תיקייה</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button onClick={save} disabled={isSaving} style={{ padding: "0.55rem 1.3rem", backgroundColor: isSaving ? "#9ca3af" : "#10b981", color: "white", border: "none", borderRadius: "6px", fontWeight: "bold", cursor: isSaving ? "not-allowed" : "pointer" }}>
              {isSaving ? "שומר..." : "שמור לספר המתכונים"}
            </button>
            <button onClick={() => { setDraft(null); setNotes([]); }} disabled={isSaving} style={{ padding: "0.55rem 1rem", backgroundColor: "#e5e7eb", border: "none", borderRadius: "6px", cursor: "pointer" }}>
              בטל
            </button>
          </div>
        </section>
      )}
    </main>
  );
}