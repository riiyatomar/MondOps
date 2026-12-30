export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/**
 * Supports Supabase's modern Publishable Key (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
 * as well as the legacy anon key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`).
 * Both are client-safe public keys constrained by PostgreSQL Row-Level Security.
 */
export function getSupabaseConfig(): SupabaseConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return null;
  }

  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function getMissingSupabaseEnvVars(): string[] {
  const missing: string[] = [];
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
    missing.push("NEXT_PUBLIC_SUPABASE_URL");
  }
  const hasPublicKey =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) ||
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim());
  if (!hasPublicKey) {
    missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }
  return missing;
}
