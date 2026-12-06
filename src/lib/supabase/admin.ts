import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getSupabaseUrl } from "./config";
import { getSupabaseSecretKey } from "./server-env";

/**
 * Secret-key client. NEVER import this module from client components.
 * It is only used by the read-only AI endpoint on the server.
 */
export function createAdminSupabaseClient() {
  return createClient(getSupabaseUrl(), getSupabaseSecretKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
