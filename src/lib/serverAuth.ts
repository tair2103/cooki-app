// src/lib/serverAuth.ts
// Server-side auth and quota checks (/api routes). Runs on the server only.
// Principle: the browser sends the auth token, and the server verifies it against Supabase instead of trusting what the browser says.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { QUOTAS, bearerToken, quotaVerdict, reservationId, type QuotaKind } from "@/lib/quotaConfig";

export type Authed = { ok: true; supabase: SupabaseClient; userId: string };
export type AuthFailed = { ok: false; response: NextResponse };

export async function authenticate(request: Request): Promise<Authed | AuthFailed> {
  const fail = (status: number, error: string): AuthFailed => ({ ok: false, response: NextResponse.json({ error }, { status }) });

  const token = bearerToken(request.headers.get("authorization"));
  if (!token) return fail(401, "צריך להתחבר כדי להשתמש בזה.");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    console.error("חסרים NEXT_PUBLIC_SUPABASE_URL או NEXT_PUBLIC_SUPABASE_ANON_KEY בשרת");
    return fail(500, "שגיאת הגדרות בשרת.");
  }

  // A client acting on behalf of the user (with their token), so auth.uid() in SQL and RLS work for them
  const supabase = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // verification against the Supabase auth server (not just decoding the token)
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return fail(401, "ההתחברות פגה. צריך להתחבר מחדש.");

  return { ok: true, supabase, userId: data.user.id };
}

export type QuotaGrant = { ok: true; reservation: string | null } | { ok: false; response: NextResponse };

// Checks and increments the quota counter. If the caller must stop: ok=false with a ready error response.
// If allowed: reservation is the id that allows refunding the quota if the action fails because of the AI (it never leaves the server).
export async function enforceQuota(supabase: SupabaseClient, kind: QuotaKind): Promise<QuotaGrant> {
  const { data, error } = await supabase.rpc("consume_ai_quota", {
    p_kind: kind,
    p_user_limit: QUOTAS[kind].user,
    p_global_limit: QUOTAS[kind].global,
  });
  if (error) console.error("בדיקת מכסה נכשלה:", error);
  const verdict = quotaVerdict(kind, data, !!error);
  if (!verdict.allowed) return { ok: false, response: NextResponse.json({ error: verdict.error }, { status: verdict.status }) };
  return { ok: true, reservation: reservationId(data) };
}

// Refunds quota that was used in vain. A failed refund does not fail the request (it is only logged).
export async function refundQuota(supabase: SupabaseClient, reservation: string | null): Promise<void> {
  if (!reservation) return;
  try {
    const { data, error } = await supabase.rpc("refund_ai_quota", { p_reservation: reservation });
    if (error) console.error("החזרת מכסה נכשלה:", error);
    else if (data !== true) console.log("המכסה לא הוחזרה (כבר הוחזרה, חלף הזמן או הגענו למגבלת ההחזרות)");
  } catch (e) {
    console.error("החזרת מכסה נכשלה:", e);
  }
}
