import { useCallback, useEffect, useState } from "react";
import type { Folder } from "../types";
import { loadJSON, saveJSON, uid } from "./utils";

/** Sohbet dışındaki kullanıcı verisi: yalnızca klasörler. */
type Meta = { folders: Folder[] };

const KEY = "sentez:meta";

function load(): Meta {
  const m = loadJSON<Partial<Meta>>(KEY, {});
  return { folders: Array.isArray(m.folders) ? m.folders : [] };
}

export type MetaApi = ReturnType<typeof useMeta>;

export function useMeta() {
  const [meta, setMeta] = useState<Meta>(load);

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
    setMeta((m) => ({ ...m, folders: m.folders.filter((f) => f.id !== id) }));
  }, []);

  return { folders: meta.folders, addFolder, renameFolder, deleteFolder };
}
