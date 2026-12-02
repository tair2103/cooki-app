// src/lib/apiFetch.ts
// Like fetch, but attaches the user's auth token. Every call to the /api routes should go through it.
import { supabase } from "@/lib/supabase";

export async function authedFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const { data } = await supabase.auth.getSession(); // refreshes an expired token when possible
  const token = data.session?.access_token;
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(input, { ...init, headers });
}
