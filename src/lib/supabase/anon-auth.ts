import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

// Ensures the current browser has a Supabase identity — reuses whatever
// session (anonymous or real) already exists, only signing in anonymously
// if there is none yet, so a participant resumes as the same identity
// across refreshes on the same device.
export async function ensureSession(
  supabase: SupabaseClient<Database>,
): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session?.user) return session.user.id;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user) {
    throw error ?? new Error("anonymous sign-in failed");
  }
  return data.user.id;
}
