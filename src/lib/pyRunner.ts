/**
 * Tarayıcıda Python (Pyodide / WebAssembly). Sunucu gerekmez.
 * Pyodide, MPL-2.0 lisanslıdır; jsDelivr CDN'inden yüklenir, pakete gömülmez.
 */
import workerSource from "./pyWorker.js?raw";

export const PYODIDE_BASE = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";

export type PyEvent =
  | { type: "status"; text: string }
  | { type: "out"; text: string }
  | { type: "err"; text: string }
  | { type: "img"; text: string }
  | { type: "done" }
  | { type: "error"; text: string }
  | { type: "stopped" };

let worker: Worker | null = null;
let finish: (() => void) | null = null;

function getWorker(): Worker {
  if (worker) return worker;
  const src = workerSource.split("__PYODIDE_BASE__").join(PYODIDE_BASE);
  const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
  worker = new Worker(url);
  return worker;
}

/** Kodu çalıştırır; olaylar onEvent ile akar. Bitince (hata dahil) çözülür. */
export function runPython(code: string, onEvent: (e: PyEvent) => void): Promise<void> {
  stopPython(false);
  return new Promise((resolve) => {
    const w = getWorker();
    const end = () => {
      finish = null;
      w.onmessage = null;
      w.onerror = null;
      resolve();
    };
    finish = () => {
      onEvent({ type: "stopped" });
      end();
    };
    w.onmessage = (e: MessageEvent<{ type: PyEvent["type"]; text?: string }>) => {
      const { type, text = "" } = e.data;
      onEvent({ type, text } as PyEvent);
      if (type === "done" || type === "error") end();
    };
    w.onerror = (e) => {
      onEvent({ type: "error", text: e.message || "Python çalışma ortamı yüklenemedi (ağ bağlantını kontrol et)." });
      worker?.terminate();
      worker = null;
      end();
    };
    w.postMessage({ type: "run", code });
  });
}

/** Çalışmayı durdurur (worker sonlandırılır; sonraki çalıştırma temiz başlar). */
export function stopPython(notify = true) {
  if (!worker) return;
  if (notify || finish) {
    worker.terminate();
    worker = null;
    finish?.();
  }
}

/** Python ortamını sıfırlar (değişkenler, kurulu paketler gider). */
export function resetPython() {
  worker?.terminate();
  worker = null;
  finish?.();
}
