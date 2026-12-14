import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import type { Settings } from "../types";
import { getSupabase } from "./supabase";

const MESSAGES: [RegExp, string][] = [
  [/invalid login credentials/i, "E-posta veya şifre hatalı."],
  [/email not confirmed/i, "E-postanı henüz doğrulamadın. Gelen kutundaki bağlantıya tıkla."],
  [/user already registered/i, "Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene."],
  [/password should be at least/i, "Şifre en az 6 karakter olmalı."],
  [/unable to validate email|invalid email/i, "Geçerli bir e-posta adresi gir."],
  [/rate limit|too many/i, "Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene."],
  [/provider is not enabled|unsupported provider/i, "Bu giriş yöntemi Supabase projesinde etkin değil."],
  [/failed to fetch|network/i, "Sunucuya ulaşılamadı. Bağlantını ve Supabase adresini kontrol et."],
];

const tr = (m: string) => MESSAGES.find(([re]) => re.test(m))?.[1] ?? m;

export type Result = { ok: true; info?: string } | { ok: false; error: string };

export function useAuth(settings: Pick<Settings, "supabaseUrl" | "supabaseKey">) {
  const client = useMemo(() => getSupabase(settings), [settings.supabaseUrl, settings.supabaseKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!!client);

  useEffect(() => {
    setSession(null);
    if (!client) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    client.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setLoading(false);
    });
    const { data } = client.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [client]);

  const wrap = useCallback(
    async (fn: () => Promise<{ error: { message: string } | null }>, info?: string): Promise<Result> => {
      if (!client) return { ok: false, error: "Supabase ayarlanmamış." };
      try {
        const { error } = await fn();
        return error ? { ok: false, error: tr(error.message) } : { ok: true, info };
      } catch (e) {
        return { ok: false, error: tr(e instanceof Error ? e.message : "Bilinmeyen hata") };
      }
    },
    [client],
  );

  const redirectTo = typeof window !== "undefined" ? window.location.origin + window.location.pathname : undefined;

  const signIn = useCallback(
    (email: string, password: string) => wrap(() => client!.auth.signInWithPassword({ email, password })),
    [client, wrap],
  );

  const signUp = useCallback(
    async (email: string, password: string): Promise<Result> => {
      if (!client) return { ok: false, error: "Supabase ayarlanmamış." };
      try {
        const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
        if (error) return { ok: false, error: tr(error.message) };
        if (!data.session) return { ok: true, info: "Doğrulama e-postası gönderildi. Bağlantıya tıkladıktan sonra giriş yapabilirsin." };
        return { ok: true };
      } catch (e) {
        return { ok: false, error: tr(e instanceof Error ? e.message : "Bilinmeyen hata") };
      }
    },
    [client, redirectTo],
  );

  const magicLink = useCallback(
    (email: string) =>
      wrap(() => client!.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } }), "Giriş bağlantısı e-postana gönderildi."),
    [client, redirectTo, wrap],
  );

  const google = useCallback(
    () => wrap(() => client!.auth.signInWithOAuth({ provider: "google", options: { redirectTo } })),
    [client, redirectTo, wrap],
  );

  const signOut = useCallback(async () => {
    await client?.auth.signOut();
  }, [client]);

  const user: User | null = session?.user ?? null;

  return { client, configured: !!client, user, loading, signIn, signUp, magicLink, google, signOut };
}

export type AuthApi = ReturnType<typeof useAuth>;
