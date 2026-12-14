import { useCallback, useEffect, useMemo, useState } from "react";
import type { Folder, Memory, UsageDay } from "../types";
import { loadJSON, saveJSON, uid } from "./utils";

/** Sohbet dışındaki kullanıcı verisi: klasörler, hafıza, kullanım sayacı. */
export type Meta = {
  folders: Folder[];
  memories: Memory[];
  /** cihaz → gün → sayaç (cihaz bazlı tutulur ki eşitlemede toplamlar çiftlenmesin) */
  usage: Record<string, Record<string, UsageDay>>;
  /** Silinen klasör / hafıza kimlikleri (eşitleme için) */
  deleted: Record<string, number>;
};

const KEY = "sentez:meta";
const DEVICE_KEY = "sentez:device";

export const EMPTY_META: Meta = { folders: [], memories: [], usage: {}, deleted: {} };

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

const norm = (s: string) => s.toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();

function load(): Meta {
  const m = loadJSON<Partial<Meta>>(KEY, {});
  return {
    folders: Array.isArray(m.folders) ? m.folders : [],
    memories: Array.isArray(m.memories) ? m.memories : [],
    usage: m.usage && typeof m.usage === "object" ? m.usage : {},
    deleted: m.deleted && typeof m.deleted === "object" ? m.deleted : {},
  };
}

function mergeList<T extends { id: string; updatedAt: number }>(a: T[], b: T[], deleted: Record<string, number>): T[] {
  const map = new Map<string, T>();
  for (const it of [...a, ...b]) {
    const cur = map.get(it.id);
    if (!cur || it.updatedAt > cur.updatedAt) map.set(it.id, it);
  }
  return [...map.values()].filter((it) => !(deleted[it.id] && deleted[it.id] >= it.updatedAt));
}

/** İki cihazın meta verisini birleştirir. */
export function mergeMeta(local: Meta, remote: Meta, me: string): Meta {
  const deleted = { ...remote.deleted };
  for (const [k, v] of Object.entries(local.deleted)) deleted[k] = Math.max(deleted[k] ?? 0, v);
  const usage: Meta["usage"] = { ...remote.usage };
  if (local.usage[me]) usage[me] = local.usage[me];
  return {
    folders: mergeList(local.folders, remote.folders, deleted),
    memories: mergeList(local.memories, remote.memories, deleted),
    usage,
    deleted,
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
      deleted: { ...m.deleted, [id]: Date.now() },
    }));
  }, []);

  const addMemory = useCallback((text: string) => {
    const t = text.replace(/\s+/g, " ").trim().slice(0, 300);
    if (t.length < 3) return false;
    let added = true;
    setMeta((m) => {
      if (m.memories.some((x) => norm(x.text) === norm(t))) {
        added = false;
        return m;
      }
      const now = Date.now();
      return { ...m, memories: [...m.memories, { id: uid(), text: t, createdAt: now, updatedAt: now }].slice(-100) };
    });
    return added;
  }, []);

  const updateMemory = useCallback((id: string, text: string) => {
    const t = text.replace(/\s+/g, " ").trim().slice(0, 300);
    if (!t) return;
    setMeta((m) => ({ ...m, memories: m.memories.map((x) => (x.id === id ? { ...x, text: t, updatedAt: Date.now() } : x)) }));
  }, []);

  const removeMemory = useCallback((id: string) => {
    setMeta((m) => ({
      ...m,
      memories: m.memories.filter((x) => x.id !== id),
      deleted: { ...m.deleted, [id]: Date.now() },
    }));
  }, []);

  const clearMemories = useCallback(() => {
    setMeta((m) => {
      const now = Date.now();
      const deleted = { ...m.deleted };
      for (const x of m.memories) deleted[x.id] = now;
      return { ...m, memories: [], deleted };
    });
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
    memories: meta.memories,
    usageByDay,
    addFolder,
    renameFolder,
    deleteFolder,
    addMemory,
    updateMemory,
    removeMemory,
    clearMemories,
    recordUsage,
    clearUsage,
  };
}
