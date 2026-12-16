import type { Attachment, Effort, Message, Settings, Source } from "../types";
import { buildDocumentContext } from "./documents";
import { sourcesPrompt } from "./webSearch";
import type { ErrorCode } from "./errors";

/* ───────────────────────── SENTEZ API AYARLARI ─────────────────────────
 *
 *  API anahtarını 3 yoldan biriyle verebilirsin (öncelik sırasıyla):
 *
 *   1) Siteden:  Ayarlar → API → "API anahtarı" kutusu  (önerilen, kodda anahtar kalmaz)
 *   2) .env:     proje köküne `.env` dosyası aç →  VITE_SENTEZ_API_KEY=anahtarın
 *   3) Doğrudan aşağıdaki BUILT_IN_API_KEY satırına yaz (repo herkese açıksa PUSHLAMA!)
 */
export const API_BASE = "https://sentez-api.vercel.app/v1";
/** NVIDIA NIM gerçek adresi (yalnızca gösterim için; istekler proxy'den geçer). */
export const NIM_BASE = "https://integrate.api.nvidia.com/v1";
/** NIM yalnızca build.nvidia.com origin'ine CORS izni verir → tarayıcıdan doğrudan çağrılamaz.
 *  İstekler aynı origin üzerinden proxy'lenir: geliştirme Vite middleware'i, üretim Netlify/Vercel fonksiyonu. */
export const NIM_PROXY = "/nim-api";

export const BUILT_IN_API_KEY = ""; // ← 3. yol: anahtarını buraya, tırnakların arasına yaz

/* ───────────────────────────────────────────────────────────────────── */

const env = (import.meta as ImportMeta & { env?: Record<string, string> }).env ?? {};
const ENV_KEY = (env.VITE_SENTEZ_API_KEY ?? "").trim();
const NIM_ENV_KEY = (env.VITE_NIM_API_KEY ?? "").trim();

type ProviderSettings = Pick<Settings, "apiKey" | "nimKey" | "apiProvider">;

/** Seçili altyapının uç noktası. NIM proxy üzerinden gider (CORS engeli). */
export function apiBase(settings?: ProviderSettings): string {
  return settings?.apiProvider === "nvidia" ? NIM_PROXY : API_BASE;
}

/** Kullanılacak anahtar: Ayarlar'daki > .env > koddaki. Boşsa demo mod. */
export function resolveApiKey(settings?: ProviderSettings): string {
  if (settings?.apiProvider === "nvidia") return (settings?.nimKey ?? "").trim() || NIM_ENV_KEY;
  return (settings?.apiKey ?? "").trim() || ENV_KEY || BUILT_IN_API_KEY.trim();
}

export function keySource(settings?: ProviderSettings): "settings" | "env" | "code" | "none" {
  if (settings?.apiProvider === "nvidia") {
    if ((settings?.nimKey ?? "").trim()) return "settings";
    if (NIM_ENV_KEY) return "env";
    return "none";
  }
  if ((settings?.apiKey ?? "").trim()) return "settings";
  if (ENV_KEY) return "env";
  if (BUILT_IN_API_KEY.trim()) return "code";
  return "none";
}

export class ApiError extends Error {
  code: ErrorCode;
  status?: number;
  constructor(code: ErrorCode, message?: string, status?: number) {
    super(message ?? code);
    this.code = code;
    this.status = status;
  }
}

function codeFromResponse(status: number, body: string): ErrorCode {
  const b = body.toLowerCase();
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "rate_limit";
  if (status === 408 || status === 504) return "timeout";
  if (status === 413 || /context|too long|maximum.*token|token.*limit/.test(b)) return "context_too_long";
  if (/content.?(policy|filter)|safety|moderation/.test(b)) return "content_filtered";
  if (status === 404 || status === 503 || /model.*(not found|unavailable|does not exist)/.test(b)) return "model_unavailable";
  if (status >= 500) return "server";
  return "unknown";
}

async function failFromResponse(res: Response): Promise<never> {
  let text = "";
  try {
    text = await res.text();
  } catch {
    /* yok say */
  }
  let msg = text;
  try {
    const j = JSON.parse(text);
    msg = j?.error?.message ?? j?.message ?? text;
  } catch {
    /* düz metin */
  }
  throw new ApiError(codeFromResponse(res.status, msg), msg, res.status);
}

function normalizeError(e: unknown, timedOut: boolean): ApiError {
  if (e instanceof ApiError) return e;
  if (timedOut) return new ApiError("timeout");
  if (e instanceof TypeError) return new ApiError("network", e.message);
  return new ApiError("unknown", e instanceof Error ? e.message : String(e));
}

const authHeaders = (key: string) => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${key}`,
});

/* ───────────────────────── Sohbet (OpenAI uyumlu, SSE akışı) ───────────────────────── */

type ChatPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string | ChatPart[] };

function userContent(content: string, attachments?: Attachment[]): string | ChatPart[] {
  if (!attachments?.length) return content;
  const images = attachments.filter((a) => a.mime.startsWith("image/") && a.dataUrl);
  const others = attachments.filter((a) => !images.includes(a));
  const text = [content, ...others.map((a) => (a.text ? `[Ekli belge: ${a.name}]` : `[Ekli dosya: ${a.name}]`))].filter(Boolean).join("\n\n");
  if (!images.length) return text;
  return [
    { type: "text", text: text || "Bu görseli incele." },
    ...images.map((a) => ({ type: "image_url" as const, image_url: { url: a.dataUrl! } })),
  ];
}

export type PromptOpts = {
  systemPrompt: string;
  userName: string;
  /** undefined: web araması kapalı; dizi: arama yapıldı */
  sources?: Source[];
};

export function buildChatMessages(history: Message[], o: PromptOpts): ChatMessage[] {
  const lastUser = [...history].reverse().find((m) => m.role === "user");
  const docs = new Map<string, Attachment>();
  for (const m of history) for (const a of m.attachments ?? []) if (a.text) docs.set(a.id, a);
  const docContext = buildDocumentContext([...docs.values()], lastUser?.content ?? "");

  const sys = [
    o.systemPrompt.trim(),
    o.userName.trim() ? `Kullanıcının adı: ${o.userName.trim()}.` : "",
    docContext
      ? `Kullanıcı aşağıdaki belge(ler)i yükledi. Belgeyle ilgili soruları öncelikle bu içeriğe dayanarak yanıtla; cevap belgede yoksa bunu açıkça söyle.\n\n${docContext}`
      : "",
    o.sources ? sourcesPrompt(o.sources) : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const out: ChatMessage[] = [];
  if (sys) out.push({ role: "system", content: sys });
  for (const m of history) {
    if (m.status === "error") continue;
    if (m.role === "user") out.push({ role: "user", content: userContent(m.content, m.attachments) });
    else if (m.content) out.push({ role: "assistant", content: m.content });
  }
  return out;
}

type StreamOpts = {
  key: string;
  model: string;
  messages: ChatMessage[];
  effort?: Effort;
  thinks?: boolean;
  signal: AbortSignal;
  onReasoning: (chunk: string) => void;
  onContent: (chunk: string) => void;
  timeoutMs?: number;
  /** Uç nokta (varsayılan: Sentez API). NVIDIA NIM için NIM_BASE verilir. */
  base?: string;
  /** reasoning_effort parametresi gönderilsin mi (NIM'de şimdilik kapalı: model varsayılanıyla düşünür). */
  sendEffort?: boolean;
};

export async function streamChat(o: StreamOpts): Promise<void> {
  const ctrl = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, o.timeoutMs ?? 60_000);
  };
  const onAbort = () => ctrl.abort();
  o.signal.addEventListener("abort", onAbort);
  arm();

  try {
    const res = await fetch(`${o.base ?? API_BASE}/chat/completions`, {
      method: "POST",
      headers: authHeaders(o.key),
      signal: ctrl.signal,
      body: JSON.stringify({
        model: o.model,
        messages: o.messages,
        stream: true,
        ...(o.thinks && o.effort && o.sendEffort !== false ? { reasoning_effort: o.effort } : {}),
      }),
    });
    if (!res.ok) await failFromResponse(res);

    const ctype = res.headers.get("content-type") ?? "";
    if (!res.body || !ctype.includes("text/event-stream")) {
      // Akış desteklenmiyorsa normal JSON yanıtı
      const j = await res.json();
      const msg = j?.choices?.[0]?.message;
      if (msg?.reasoning_content || msg?.reasoning) o.onReasoning(msg.reasoning_content ?? msg.reasoning);
      if (msg?.content) o.onContent(msg.content);
      return;
    }

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    for (;;) {
      arm();
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        try {
          const j = JSON.parse(data);
          if (j?.error) throw new ApiError(codeFromResponse(500, j.error.message ?? ""), j.error.message);
          const d = j?.choices?.[0]?.delta;
          const r = d?.reasoning_content ?? d?.reasoning;
          if (r) o.onReasoning(r);
          if (d?.content) o.onContent(d.content);
        } catch (e) {
          if (e instanceof ApiError) throw e;
          /* bozuk satırı atla */
        }
      }
    }
  } catch (e) {
    if (o.signal.aborted) throw e; // kullanıcı durdurdu
    throw normalizeError(e, timedOut);
  } finally {
    clearTimeout(timer);
    o.signal.removeEventListener("abort", onAbort);
  }
}

/* ───────────────────────── Görsel üretimi ───────────────────────── */

export async function generateImage(o: { key: string; model: string; prompt: string; signal: AbortSignal; base?: string }): Promise<string> {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, 120_000);
  const onAbort = () => ctrl.abort();
  o.signal.addEventListener("abort", onAbort);
  try {
    const res = await fetch(`${o.base ?? API_BASE}/images/generations`, {
      method: "POST",
      headers: authHeaders(o.key),
      signal: ctrl.signal,
      body: JSON.stringify({ model: o.model, prompt: o.prompt, n: 1 }),
    });
    if (!res.ok) {
      try {
        await failFromResponse(res);
      } catch (e) {
        if (e instanceof ApiError && (e.code === "unknown" || e.code === "server")) throw new ApiError("image_failed", e.message, e.status);
        throw e;
      }
    }
    const j = await res.json();
    const item = j?.data?.[0];
    if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`;
    if (item?.url) return String(item.url);
    throw new ApiError("image_failed", "Yanıtta görsel yok");
  } catch (e) {
    if (o.signal.aborted) throw e;
    throw normalizeError(e, timedOut);
  } finally {
    clearTimeout(timer);
    o.signal.removeEventListener("abort", onAbort);
  }
}

/* ───────────────────────── Anahtar testi ───────────────────────── */

export async function testApiKey(key: string, base?: string, model?: string): Promise<{ ok: true } | { ok: false; code: ErrorCode; message: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(`${base ?? API_BASE}/chat/completions`, {
      method: "POST",
      headers: authHeaders(key),
      signal: ctrl.signal,
      body: JSON.stringify({ model: model ?? "sentez-snap-1", max_tokens: 1, messages: [{ role: "user", content: "hi" }] }),
    });
    if (res.ok) return { ok: true };
    try {
      await failFromResponse(res);
    } catch (e) {
      const err = e as ApiError;
      return { ok: false, code: err.code, message: err.message };
    }
    return { ok: false, code: "unknown", message: "" };
  } catch (e) {
    const err = normalizeError(e, ctrl.signal.aborted);
    return { ok: false, code: err.code, message: err.message };
  } finally {
    clearTimeout(timer);
  }
}
