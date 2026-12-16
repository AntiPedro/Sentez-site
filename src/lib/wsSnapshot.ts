/**
 * /workspace anlık görüntüsü: IndexedDB'de (aynı origin) saklanır.
 * Ajan terminali sekmesi her değişiklikten sonra görüntüyü yazar; sekme/sayfa
 * yenilenip sandbox sıfırlanınca önceki oturumun dosyaları geri yüklenir.
 */

export type SnapFile = { path: string; data: Uint8Array };
export type Snapshot = { t: number; files: SnapFile[] };

const DB_NAME = "sentez-ws";
const STORE = "snap";
const KEY = "workspace";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE);
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function saveSnapshot(snap: Snapshot): Promise<void> {
  const db = await open();
  try {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(snap, KEY);
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function loadSnapshot(): Promise<Snapshot | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await open();
    const store = db.transaction(STORE, "readonly").objectStore(STORE);
    const rq = store.get(KEY);
    const snap = await new Promise<Snapshot | null>((resolve, reject) => {
      rq.onsuccess = () => resolve((rq.result as Snapshot) ?? null);
      rq.onerror = () => reject(rq.error);
    });
    return snap;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function clearSnapshot(): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await open();
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(KEY);
    await txDone(tx);
  } catch {
    /* yoksa sorun değil */
  } finally {
    db?.close();
  }
}