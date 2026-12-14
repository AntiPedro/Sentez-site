import { useEffect, useState } from "react";
import { Download, Loader2, MessageSquareOff } from "lucide-react";
import type { Conversation } from "../types";
import { getSupabase } from "../lib/supabase";
import { loadShared, parseShareHash, type SharePayload } from "../lib/share";
import { loadJSON, saveJSON, uid } from "../lib/utils";
import { Markdown } from "./Markdown";
import { prettyName } from "../lib/models";

/** #/s/<id> veya #/p/<veri> bağlantılarının salt okunur görünümü. */
export function SharedView({ hash, supabaseCfg }: { hash: string; supabaseCfg: { supabaseUrl: string; supabaseKey: string } }) {
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");
  const [data, setData] = useState<SharePayload | null>(null);

  useEffect(() => {
    let alive = true;
    const ref = parseShareHash(hash);
    setState("loading");
    if (!ref) {
      setState("missing");
      return;
    }
    loadShared(ref, getSupabase(supabaseCfg)).then((p) => {
      if (!alive) return;
      setData(p);
      setState(p ? "ok" : "missing");
    });
    return () => {
      alive = false;
    };
  }, [hash, supabaseCfg.supabaseUrl, supabaseCfg.supabaseKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.title = data ? `${data.title} · Sentez` : "Paylaşılan sohbet · Sentez";
  }, [data]);

  // Kullanıcının tema tercihi
  useEffect(() => {
    const s = loadJSON<{ theme?: string }>("sentez:settings", {});
    const dark = s.theme === "dark" || (s.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
  }, []);

  const leave = () => {
    window.location.hash = "";
    window.location.reload();
  };

  const copyToMine = () => {
    if (!data) return;
    const now = Date.now();
    const conv: Conversation = {
      id: uid(),
      title: data.title,
      createdAt: now,
      updatedAt: now,
      messages: data.messages.map((m, i) => ({
        id: uid(),
        role: m.role,
        content: m.content,
        model: m.model,
        sources: m.sources,
        createdAt: now + i,
        status: "done" as const,
      })),
    };
    saveJSON("sentez:conversations", [conv, ...loadJSON<Conversation[]>("sentez:conversations", [])]);
    saveJSON("sentez:active", conv.id);
    leave();
  };

  return (
    <div className="flex h-full flex-col bg-bg text-fg">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button onClick={leave} className="text-base font-semibold tracking-tight hover:opacity-70">
            Sentez
          </button>
          <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs text-muted ring-1 ring-line">Paylaşılan sohbet</span>
        </div>
        {state === "ok" && (
          <button onClick={copyToMine} className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm text-ink-fg hover:opacity-85">
            <Download size={14} />
            <span className="max-sm:hidden">Sohbetlerime ekle</span>
            <span className="sm:hidden">Ekle</span>
          </button>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {state === "loading" && (
          <div className="flex h-full items-center justify-center gap-2 text-sm text-muted">
            <Loader2 size={16} className="animate-spin" />
            Yükleniyor…
          </div>
        )}
        {state === "missing" && (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <MessageSquareOff size={28} className="text-muted" />
            <p className="text-lg font-medium">Bu sohbet bulunamadı</p>
            <p className="max-w-sm text-sm text-muted">Bağlantı hatalı, kapatılmış ya da bu cihazdan erişilemiyor olabilir.</p>
            <button onClick={leave} className="mt-2 rounded-full bg-ink px-5 py-2 text-sm text-ink-fg hover:opacity-85">
              Sentez'e git
            </button>
          </div>
        )}
        {state === "ok" && data && (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pb-16 pt-8 sm:px-6">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">{data.title}</h1>
              <p className="mt-1 text-sm text-muted">{new Date(data.createdAt).toLocaleDateString("tr-TR", { dateStyle: "long" })}</p>
            </div>
            {data.messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl bg-surface px-4 py-2.5 text-[15px] leading-6">{m.content}</div>
                </div>
              ) : (
                <div key={i}>
                  <Markdown text={m.content} />
                  {m.model && <p className="mt-1 text-xs text-muted">{prettyName(m.model)}</p>}
                </div>
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}
