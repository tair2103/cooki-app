// src/lib/authLogic.ts
// Pure auth logic: form validation, translating errors to Hebrew, and short-lived memory of the consent.
// No Supabase and no React, so it can be tested on its own.

// After any material change to the terms or policy: update this value and every user will be asked to accept again.
export const TERMS_VERSION = "2026-11-26";
export const MIN_PASSWORD = 8;
// Google sign-in. Enable (true) only after configuring Google in Supabase (Authentication -> Providers).
export const GOOGLE_LOGIN_ENABLED = false;
export const MAX_PASSWORD = 72; // bcrypt limit
const MAX_EMAIL = 254;

export type AuthMode = "login" | "signup" | "forgot";

export function validateAuthForm(input: {
  mode: AuthMode;
  email: string;
  password: string;
  accepted: boolean;
}): string | null {
  const email = input.email.trim();
  if (!email) return "צריך להזין אימייל.";
  if (email.length > MAX_EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "כתובת האימייל לא נראית תקינה.";
  }
  if (input.mode === "forgot") return null;

  if (!input.password) return "צריך להזין סיסמה.";
  if (input.mode === "signup") {
    if (input.password.length < MIN_PASSWORD) return `הסיסמה צריכה להיות לפחות ${MIN_PASSWORD} תווים.`;
    if (input.password.length > MAX_PASSWORD) return `הסיסמה ארוכה מדי (עד ${MAX_PASSWORD} תווים).`;
    if (!input.accepted) return "כדי להירשם צריך לאשר את תנאי השימוש ואת מדיניות הפרטיות.";
  }
  return null;
}

export function validateNewPassword(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD) return `הסיסמה צריכה להיות לפחות ${MIN_PASSWORD} תווים.`;
  if (password.length > MAX_PASSWORD) return `הסיסמה ארוכה מדי (עד ${MAX_PASSWORD} תווים).`;
  if (password !== confirm) return "שתי הסיסמאות לא זהות.";
  return null;
}

// Translates a Supabase error into a Hebrew message. Never shows raw error text to the user.
export function mapAuthError(message: string | null | undefined, code?: string | null): string {
  const text = `${code ?? ""} ${message ?? ""}`.toLowerCase();
  if (/signup_not_allowed|database error saving new user|database error/.test(text)) {
    return "ההרשמה כרגע בהזמנה בלבד, והכתובת הזו לא ברשימה המאושרת.";
  }
  if (/invalid_credentials|invalid login credentials/.test(text)) return "אימייל או סיסמה שגויים.";
  if (/email_not_confirmed|email not confirmed/.test(text)) return "צריך לאשר את האימייל. אפשר לבדוק בתיבת הדואר.";
  if (/over_email_send_rate_limit|rate limit|too many|over_request_rate_limit/.test(text)) {
    return "בוצעו יותר מדי ניסיונות. כדאי לחכות כמה דקות.";
  }
  if (/weak_password|password should be|password is too/.test(text)) return "הסיסמה חלשה מדי.";
  if (/user_already_exists|already registered/.test(text)) return "כבר קיים חשבון עם האימייל הזה. אפשר להתחבר.";
  if (/same_password|different from the old/.test(text)) return "הסיסמה החדשה צריכה להיות שונה מהקודמת.";
  if (/access_denied|otp_expired|expired|invalid.*(link|token)/.test(text)) {
    return "הקישור לא תקף או שפג תוקפו. אפשר לבקש קישור חדש.";
  }
  return "משהו השתבש. אפשר לנסות שוב.";
}

// After returning from Google (or an email link) an error arrives in the URL, in the # or the ?.
export function parseAuthErrorFromUrl(hash: string, search: string): string | null {
  for (const part of [hash, search]) {
    const params = new URLSearchParams(part.replace(/^[#?]/, ""));
    const description = params.get("error_description");
    const error = params.get("error");
    if (description || error) {
      return mapAuthError(description ?? error, params.get("error_code") ?? params.get("error"));
    }
  }
  return null;
}

// ---- Consent given in the sign-up form ----
// Kept only in page memory (not localStorage), only for the email that signed up, and only briefly.
// This way one person's consent cannot leak to another account, and no consent is recorded unless sign-up actually succeeded.
export const SIGNUP_ACCEPTANCE_TTL_MS = 2 * 60 * 1000;
export type SignupAcceptance = { email: string; t: number };

export function acceptedAtSignup(
  acceptance: SignupAcceptance | null,
  userEmail: string | null | undefined,
  now: number
): boolean {
  if (!acceptance || !userEmail) return false;
  const age = now - acceptance.t;
  return (
    acceptance.email.trim().toLowerCase() === userEmail.trim().toLowerCase() &&
    age >= 0 &&
    age <= SIGNUP_ACCEPTANCE_TTL_MS
  );
}

// Pages that are open without signing in (so the terms can be read before registering)
export function isPublicPath(pathname: string | null): boolean {
  return pathname === "/terms" || pathname === "/privacy";
}
