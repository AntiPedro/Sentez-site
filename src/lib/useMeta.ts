import { useCallback, useEffect, useMemo, useState } from "react";
import type { Folder, UsageDay } from "../types";
import { loadJSON, saveJSON, uid } from "./utils";

/** Sohbet dışındaki kullanıcı verisi: klasörler ve kullanım sayacı. */
export type Meta = {
  folders: Folder[];
  /** cihaz → gün → sayaç */
  usage: Record<string, Record<string, UsageDay>>;
};

const KEY = "sentez:meta";
const DEVICE_KEY = "sentez:device";

export const EMPTY_META: Meta = { folders: [], usage: {} };

export function getDeviceId(): string {
  let id = loadJSON<string>(DEVICE_KEY, "");
  if (!id) {
    id = uid();
    saveJSON(DEVICE_KEY, id);
  }
  return id;
}

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function load(): Meta {
  const m = loadJSON<Partial<Meta>>(KEY, {});
  return {
    folders: Array.isArray(m.folders) ? m.folders : [],
    usage: m.usage && typeof m.usage === "object" ? m.usage : {},
  };
}

export type MetaApi = ReturnType<typeof useMeta>;

export function useMeta() {
  const [meta, setMeta] = useState<Meta>(load);
  const device = useMemo(getDeviceId, []);

  useEffect(() => {
    const t = setTimeout(() => saveJSON(KEY, meta), 300);
    return () => clearTimeout(t);
  }, [meta]);

  const addFolder = useCallback((name: string) => {
    const n = name.trim().slice(0, 40);
    if (!n) return null;
    const now = Date.now();
    const f: Folder = { id: uid(), name: n, createdAt: now, updatedAt: now };
    setMeta((m) => ({ ...m, folders: [...m.folders, f] }));
    return f.id;
  }, []);

  const renameFolder = useCallback((id: string, name: string) => {
    const n = name.trim().slice(0, 40);
    if (!n) return;
    setMeta((m) => ({ ...m, folders: m.folders.map((f) => (f.id === id ? { ...f, name: n, updatedAt: Date.now() } : f)) }));
  }, []);

  const deleteFolder = useCallback((id: string) => {
    setMeta((m) => ({
      ...m,
      folders: m.folders.filter((f) => f.id !== id),
    }));
  }, []);

  const recordUsage = useCallback(
    (u: Partial<UsageDay>) => {
      const day = dayKey();
      setMeta((m) => {
        const mine = { ...(m.usage[device] ?? {}) };
        const cur = mine[day] ?? { msgs: 0, tokensIn: 0, tokensOut: 0, images: 0 };
        mine[day] = {
          msgs: cur.msgs + (u.msgs ?? 0),
          tokensIn: cur.tokensIn + (u.tokensIn ?? 0),
          tokensOut: cur.tokensOut + (u.tokensOut ?? 0),
          images: cur.images + (u.images ?? 0),
        };
        const keep = Object.keys(mine).sort().slice(-120);
        return { ...m, usage: { ...m.usage, [device]: Object.fromEntries(keep.map((k) => [k, mine[k]])) } };
      });
    },
    [device],
  );

  const clearUsage = useCallback(() => {
    setMeta((m) => ({ ...m, usage: { ...m.usage, [device]: {} } }));
  }, [device]);

  /** Tüm cihazların günlük toplamı */
  const usageByDay = useMemo(() => {
    const out: Record<string, UsageDay> = {};
    for (const days of Object.values(meta.usage)) {
      for (const [d, u] of Object.entries(days)) {
        const c = (out[d] ??= { msgs: 0, tokensIn: 0, tokensOut: 0, images: 0 });
        c.msgs += u.msgs;
        c.tokensIn += u.tokensIn;
        c.tokensOut += u.tokensOut;
        c.images += u.images;
      }
    }
    return out;
  }, [meta.usage]);

  return {
    meta,
    setMeta,
    device,
    folders: meta.folders,
    usageByDay,
    addFolder,
    renameFolder,
    deleteFolder,
    recordUsage,
    clearUsage,
  };
}
