import "server-only";

/**
 * Server-only Supabase environment checks.
 *
 * `SUPABASE_SECRET_KEY` (the new `sb_secret_...` key) must never be imported
 * into a client component or exposed through a `NEXT_PUBLIC_` variable.
 */
export function isSecretKeyConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SECRET_KEY?.trim(),
  );
}

export function getSupabaseSecretKey(): string {
  const value = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!value) {
    throw new Error("SUPABASE_SECRET_KEY が設定されていません。");
  }
  return value;
}

export function isAiViewConfigured(): boolean {
  return Boolean(process.env.AI_VIEW_SECRET_KEY?.trim());
}
