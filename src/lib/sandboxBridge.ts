/**
 * Ana uygulama ↔ "Ajan terminali" sekmesi köprüsü (BroadcastChannel, aynı origin, sunucu yok).
 * İstek: {id, op, ...}  →  yanıt: {id, ok, ...}. Karşı taraf: src/runner/agentTerm.ts
 */

type FileIn = { path: string; content?: string; data?: ArrayBuffer | Uint8Array };

export type BridgeRequest = { id: string } & (
  | { op: "ping" }
  | { op: "exec"; command: string; timeout?: number }
  | { op: "write"; files: FileIn[] }
  | { op: "read"; path: string; binary?: boolean }
  | { op: "ls"; path?: string; recursive?: boolean }
  | { op: "delete"; path: string }
  | { op: "import"; dir?: string; name?: string; zip?: ArrayBuffer; files?: { path: string; data: ArrayBuffer | Uint8Array }[] }
  | { op: "export"; dir?: string }
);
export type BridgeOp = BridgeRequest["op"];
export type BridgeReply = { id: string; ok: boolean; error?: string; [k: string]: any };
export type BridgeInfo = { phase: "loading" | "ready" | "error"; message: string; python: boolean; wisp: boolean };

export const CLOSED_MSG = "Ajan terminali kapalı. Ayarlar → Ajan → “Ajan terminalini aç” ile aç (sekme açık kalmalı).";
export const TERMINAL_PATH = "/runner-agent.html";

let channel: BroadcastChannel | null = null;
const getChannel = () => (channel ??= new BroadcastChannel("sentez-agent"));
const uid = () => (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36));

/** Düşük seviye: tek istek gönder, eşleşen yanıtı bekle. */
function send(op: BridgeOp, args: Record<string, unknown>, timeoutMs: number): Promise<BridgeReply> {
  return new Promise((resolve, reject) => {
    if (typeof BroadcastChannel === "undefined") return reject(new Error("Bu tarayıcı BroadcastChannel desteklemiyor"));
    const ch = getChannel();
    const id = uid();
    const cleanup = () => {
      clearTimeout(timer);
      ch.removeEventListener("message", on);
    };
    const on = (ev: MessageEvent) => {
      const d = ev.data as BridgeReply;
      if (d && d.id === id && typeof d.ok === "boolean") {
        cleanup();
        resolve(d);
      }
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("TIMEOUT"));
    }, timeoutMs);
    ch.addEventListener("message", on);
    ch.postMessage({ id, op, ...args });
  });
}

let lastAlive = 0;

/** Ajan terminali sekmesi açık ve yanıt veriyor mu? Açıksa durum bilgisini döner. */
export async function bridgeAlive(): Promise<BridgeInfo | null> {
  try {
    const r = await send("ping", {}, 1500);
    if (!r.ok) return null;
    lastAlive = Date.now();
    return { phase: r.phase, message: r.message, python: !!r.python, wisp: !!r.wisp };
  } catch {
    return null;
  }
}

/**
 * Sekmeye işlem gönderir. Sekme kapalıysa anlaşılır hata fırlatır.
 * `timeout` ms cinsindendir (exec için komutun kendi süresinin üstüne pay eklenir).
 */
export async function bridgeCall<T extends BridgeReply = BridgeReply>(op: BridgeOp, args: Record<string, unknown> = {}, timeout = 30_000): Promise<T> {
  if (Date.now() - lastAlive > 5000) {
    const info = await bridgeAlive();
    if (!info) throw new Error(CLOSED_MSG);
    if (info.phase === "error") throw new Error(`Ajan terminali başlatılamadı: ${info.message}`);
  }
  let r: BridgeReply;
  try {
    r = await send(op, args, timeout);
  } catch (e) {
    if (e instanceof Error && e.message === "TIMEOUT") {
      lastAlive = 0;
      throw new Error(`Ajan terminali ${Math.round(timeout / 1000)} sn içinde yanıt vermedi (sekme kapanmış ya da paketler hâlâ iniyor olabilir).`);
    }
    throw e;
  }
  if (!r.ok) throw new Error(r.error || "Bilinmeyen sandbox hatası");
  return r as T;
}

/** Kullanıcı hareketi (tıklama) içinde çağır; açılır pencere engellenirse null döner. */
export function openAgentTerminal(): Window | null {
  return window.open(TERMINAL_PATH, "sentez-agent-terminal");
}
