import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Conversation, Message } from "../types";
import { loadJSON, saveJSON } from "./utils";
import { EMPTY_META, mergeMeta, type Meta } from "./useMeta";

/**
 * Supabase ile sohbet / hafıza / klasör eşitleme (telefon ↔ bilgisayar).
 *
 * - Yerel değişiklikler kısa süre sonra yüklenir (push).
 * - Uzak değişiklikler giriş, odak, gerçek zamanlı olay ve belirli aralıklarla çekilir (pull).
 * - Her sohbetin son eşitlenen "özeti" saklanır; yerelde değişmediyse uzaktaki sürüm alınır,
 *   değiştiyse yerel sürüm yüklenir. Silmeler iki yöne de yayılır.
 * - Büyük veriler (yüklenen görseller, üretilen görseller) buluta gönderilmez.
 */

export type SyncStatus = "off" | "idle" | "syncing" | "error";

type Row = { id: string; data: Conversation; updated_at: number };

function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

const stripMsg = (m: Message): Message => ({
  ...m,
  status: m.status === "streaming" ? "stopped" : m.status,
  searching: undefined,
  image: m.image?.startsWith("data:") ? undefined : m.image,
  attachments: m.attachments?.map((a) => ({ ...a, dataUrl: undefined })),
});

export function stripConv(c: Conversation): Conversation {
  const forks = c.forks
    ? Object.fromEntries(
        Object.entries(c.forks).map(([k, f]) => [k, { ...f, variants: f.variants.map((v) => v.map(stripMsg)) }]),
      )
    : undefined;
  return { ...c, messages: c.messages.map(stripMsg), forks };
}

const hashOf = (c: Conversation) => stable(JSON.parse(JSON.stringify(stripConv(c))));

/** Uzak sürümü alırken yerelde duran büyük alanları (görsel verisi) koru. */
function restoreHeavy(remote: Conversation, local?: Conversation): Conversation {
  if (!local) return remote;
  const byId = new Map(local.messages.map((m) => [m.id, m]));
  return {
    ...remote,
    messages: remote.messages.map((m) => {
      const l = byId.get(m.id);
      if (!l) return m;
      return {
        ...m,
        image: m.image ?? l.image,
        attachments: m.attachments?.map((a) => ({ ...a, dataUrl: l.attachments?.find((x) => x.id === a.id)?.dataUrl })),
      };
    }),
  };
}

type Opts = {
  client: SupabaseClient | null;
  userId: string | null;
  convs: Conversation[];
  setConvs: Dispatch<SetStateAction<Conversation[]>>;
  streamingConvId: string | null;
  meta: Meta;
  setMeta: Dispatch<SetStateAction<Meta>>;
  device: string;
};

export function useSync(o: Opts) {
  const { client, userId, setConvs, setMeta, device } = o;
  const [status, setStatus] = useState<SyncStatus>("off");
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const convsRef = useRef(o.convs);
  convsRef.current = o.convs;
  const metaRef = useRef(o.meta);
  metaRef.current = o.meta;
  const streamRef = useRef(o.streamingConvId);
  streamRef.current = o.streamingConvId;

  const lock = useRef(false);
  const again = useRef(false);
  const lastPush = useRef(0);
  const metaPushed = useRef("");
  const storeKey = userId ? `sentez:sync:${userId}` : "";
  /** id → son eşitlenen özet. Burada olması "bu sohbet buluta gitti" demektir. */
  const pushedRef = useRef<Record<string, string>>({});

  useEffect(() => {
    pushedRef.current = storeKey ? loadJSON<Record<string, string>>(storeKey, {}) : {};
    metaPushed.current = "";
  }, [storeKey]);

  const savePushed = () => {
    if (storeKey) saveJSON(storeKey, pushedRef.current);
  };

  const fail = (e: unknown) => {
    setStatus("error");
    setError(e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : "Eşitleme hatası");
  };

  /** Yerelde değişen sohbetleri yükler, yerelde silinenleri buluttan siler. */
  const pushDirty = useCallback(async () => {
    if (!client || !userId) return;
    const pushed = pushedRef.current;
    const local = convsRef.current;
    const ids = new Set(local.map((c) => c.id));
    const up: { c: Conversation; h: string }[] = [];
    for (const c of local) {
      if (c.id === streamRef.current) continue;
      const h = hashOf(c);
      if (pushed[c.id] !== h) up.push({ c: stripConv(c), h });
    }
    const del = Object.keys(pushed).filter((id) => !ids.has(id));
    if (up.length) {
      const { error: e } = await client.from("sentez_conversations").upsert(
        up.map(({ c }) => ({ id: c.id, user_id: userId, data: c, updated_at: c.updatedAt })),
        { onConflict: "user_id,id" },
      );
      if (e) throw e;
      for (const { c, h } of up) pushed[c.id] = h;
    }
    if (del.length) {
      const { error: e } = await client.from("sentez_conversations").delete().eq("user_id", userId).in("id", del);
      if (e) throw e;
      for (const id of del) delete pushed[id];
    }
    const mj = stable(metaRef.current);
    if (mj !== metaPushed.current) {
      const { error: e } = await client
        .from("sentez_meta")
        .upsert({ user_id: userId, data: metaRef.current, updated_at: Date.now() }, { onConflict: "user_id" });
      if (e) throw e;
      metaPushed.current = mj;
    }
    if (up.length || del.length) lastPush.current = Date.now();
    savePushed();
  }, [client, userId]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Buluttaki değişiklikleri çeker ve yerelle birleştirir. */
  const pull = useCallback(async () => {
    if (!client || !userId) return;
    const [rowsRes, metaRes] = await Promise.all([
      client.from("sentez_conversations").select("id,data,updated_at").eq("user_id", userId),
      client.from("sentez_meta").select("data").eq("user_id", userId).maybeSingle(),
    ]);
    if (rowsRes.error) throw rowsRes.error;
    if (metaRes.error) throw metaRes.error;

    const remote = new Map((rowsRes.data as Row[]).map((r) => [r.id, r.data]));
    const pushed = pushedRef.current;
    const local = convsRef.current;
    const localById = new Map(local.map((c) => [c.id, c]));
    const result: Conversation[] = [];
    let changed = false;

    for (const l of local) {
      const r = remote.get(l.id);
      if (!r) {
        // Bulutta yok: daha önce eşitlenmişse başka cihazdan silinmiştir.
        if (pushed[l.id] !== undefined && pushed[l.id] === hashOf(l) && l.id !== streamRef.current) {
          delete pushed[l.id];
          changed = true;
          continue;
        }
        result.push(l);
        continue;
      }
      const lh = hashOf(l);
      const rh = hashOf(r);
      if (lh === rh) {
        pushed[l.id] = rh;
        result.push(l);
        continue;
      }
      const clean = pushed[l.id] === lh;
      const takeRemote = pushed[l.id] === undefined ? r.updatedAt > l.updatedAt : clean;
      if (takeRemote && l.id !== streamRef.current) {
        pushed[l.id] = rh;
        result.push(restoreHeavy(r, l));
        changed = true;
      } else result.push(l);
    }
    for (const [id, r] of remote) {
      if (localById.has(id)) continue;
      // Yerelde silinmiş (daha önce eşitlenmiş ama artık yok) → pushDirty buluttan silecek.
      if (pushed[id] !== undefined) continue;
      pushed[id] = hashOf(r);
      result.push(r);
      changed = true;
    }
    if (changed) setConvs(result.sort((a, b) => b.updatedAt - a.updatedAt));

    const rm = metaRes.data?.data as Meta | undefined;
    if (rm) {
      const merged = mergeMeta(metaRef.current, { ...EMPTY_META, ...rm }, device);
      if (stable(merged) !== stable(metaRef.current)) {
        metaRef.current = merged;
        setMeta(merged);
      }
    }
    savePushed();
  }, [client, userId, setConvs, setMeta, device]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = useCallback(
    async (mode: "full" | "push") => {
      if (!client || !userId) return;
      if (lock.current) {
        again.current = true;
        return;
      }
      lock.current = true;
      setStatus("syncing");
      try {
        if (mode === "full") await pull();
        await pushDirty();
        setError(null);
        setStatus("idle");
        setLastSync(Date.now());
      } catch (e) {
        fail(e);
      } finally {
        lock.current = false;
        if (again.current) {
          again.current = false;
          void run("push");
        }
      }
    },
    [client, userId, pull, pushDirty], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Oturum açılınca ve kapanınca
  useEffect(() => {
    if (!client || !userId) {
      setStatus("off");
      return;
    }
    void run("full");
  }, [client, userId, run]);

  // Yerel değişiklikleri biraz bekleyip yükle
  useEffect(() => {
    if (!client || !userId) return;
    const t = setTimeout(() => void run("push"), 1800);
    return () => clearTimeout(t);
  }, [o.convs, o.meta, client, userId, run]);

  // Odak, çevrimiçi olma, aralıklı çekme, gerçek zamanlı olaylar
  useEffect(() => {
    if (!client || !userId) return;
    const onVisible = () => document.visibilityState === "visible" && void run("full");
    const onOnline = () => void run("full");
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    const iv = setInterval(() => document.visibilityState === "visible" && void run("full"), 45_000);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = client
      .channel(`sentez-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "sentez_conversations", filter: `user_id=eq.${userId}` }, () => {
        if (Date.now() - lastPush.current < 3000) return; // kendi yazdığımız
        clearTimeout(timer);
        timer = setTimeout(() => void run("full"), 600);
      })
      .subscribe();

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      clearInterval(iv);
      clearTimeout(timer);
      void client.removeChannel(channel);
    };
  }, [client, userId, run]);

  const syncNow = useCallback(() => run("full"), [run]);

  return { status, lastSync, error, syncNow };
}

export type SyncApi = ReturnType<typeof useSync>;
