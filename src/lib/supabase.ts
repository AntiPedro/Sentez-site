import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Settings } from "../types";

/**
 * Supabase bağlantısı. Adres ve "anon" anahtar şu sırayla aranır:
 *  1) Ayarlar → Hesap
 *  2) .env → VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
 * (anon anahtar herkese açık olacak şekilde tasarlanmıştır; veriyi RLS politikaları korur)
 */
const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {};
const ENV_URL = (env.VITE_SUPABASE_URL ?? "").trim();
const ENV_KEY = (env.VITE_SUPABASE_ANON_KEY ?? "").trim();

type Cfg = Pick<Settings, "supabaseUrl" | "supabaseKey">;

export function supabaseConfig(s?: Cfg): { url: string; key: string } | null {
  const url = (s?.supabaseUrl ?? "").trim() || ENV_URL;
  const key = (s?.supabaseKey ?? "").trim() || ENV_KEY;
  if (!/^https?:\/\//.test(url) || !key) return null;
  return { url: url.replace(/\/+$/, ""), key };
}

export const supabaseFromEnv = () => !!(ENV_URL && ENV_KEY);

let cache: { id: string; client: SupabaseClient } | null = null;

export function getSupabase(s?: Cfg): SupabaseClient | null {
  const cfg = supabaseConfig(s);
  if (!cfg) return null;
  const id = `${cfg.url}|${cfg.key}`;
  if (cache?.id === id) return cache.client;
  try {
    const client = createClient(cfg.url, cfg.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
    cache = { id, client };
    return client;
  } catch {
    return null;
  }
}
