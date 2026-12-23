import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";

let cachedClient: SupabaseClient<Database> | null = null;
let pendingAnonSignIn: Promise<string> | null = null;

function readSupabaseEnv(): { url: string | undefined; anonKey: string | undefined } {
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

/**
 * Returns true when both public Supabase environment variables are configured.
 * Safe to call during SSR, static builds, and in Client Components.
 */
export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = readSupabaseEnv();
  return Boolean(url && anonKey);
}

/**
 * Returns a cached typed Supabase client singleton with persisted anonymous auth.
 * Never throws at module import time so builds succeed without `.env.local`.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (cachedClient) {
    return cachedClient;
  }

  const { url, anonKey } = readSupabaseEnv();

  if (!url || !anonKey) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local (or Vercel project environment variables)."
    );
  }

  cachedClient = createClient<Database>(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  });

  return cachedClient;
}

/**
 * Ensures the browser has a persistent Supabase anonymous session and returns `auth.uid()`.
 * Coalesces concurrent calls into a single in-flight signInAnonymously() request.
 */
export async function ensureAnonymousSession(): Promise<string> {
  const supabase = getSupabaseClient();

  const { data: existingData, error: sessionError } = await supabase.auth.getSession();
  if (!sessionError && existingData.session?.user?.id) {
    return existingData.session.user.id;
  }

  if (pendingAnonSignIn) {
    return pendingAnonSignIn;
  }

  pendingAnonSignIn = supabase.auth
    .signInAnonymously()
    .then(({ data, error }) => {
      if (error || !data.user?.id) {
        throw new Error(
          error?.message ??
            "Anonymous sign-in failed. Enable Anonymous Sign-Ins in Supabase Dashboard -> Authentication -> Providers."
        );
      }
      return data.user.id;
    })
    .finally(() => {
      pendingAnonSignIn = null;
    });

  return pendingAnonSignIn;
}

/**
 * Resets cached client/session promises (intended for unit tests only).
 */
export function resetAnonymousSessionCacheForTests(): void {
  pendingAnonSignIn = null;
}
