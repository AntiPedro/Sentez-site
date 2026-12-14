import type { Conversation, Source } from "../types";

/** Sohbet paylaşımı: verinin kendisini taşıyan, sunucusuz salt okunur bağlantı. */

export type SharePayload = {
  v: 1;
  title: string;
  createdAt: number;
  messages: { role: "user" | "assistant"; content: string; model?: string; sources?: Source[] }[];
};

export function toPayload(c: Conversation): SharePayload {
  return {
    v: 1,
    title: c.title,
    createdAt: c.createdAt,
    messages: c.messages
      .filter((m) => m.status !== "error" && (m.content || m.role === "user"))
      .map((m) => ({
        role: m.role,
        content: m.content.trim(),
        ...(m.model ? { model: m.model } : {}),
        ...(m.sources?.length ? { sources: m.sources } : {}),
      })),
  };
}

/* ───── Gömülü bağlantı (sunucusuz) ───── */

const b64url = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

async function encodeEmbedded(p: SharePayload): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(p));
  if (typeof CompressionStream !== "undefined") return "g." + b64url(await pipe(raw, new CompressionStream("gzip")));
  return "r." + b64url(raw);
}

async function decodeEmbedded(s: string): Promise<SharePayload | null> {
  try {
    const kind = s.slice(0, 2);
    let bytes: Uint8Array = fromB64url(s.slice(2));
    if (kind === "g.") bytes = await pipe(bytes, new DecompressionStream("gzip"));
    return validate(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

function validate(x: unknown): SharePayload | null {
  const p = x as SharePayload | null;
  if (!p || typeof p.title !== "string" || !Array.isArray(p.messages)) return null;
  return {
    v: 1,
    title: p.title.slice(0, 120),
    createdAt: Number(p.createdAt) || Date.now(),
    messages: p.messages
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m) => ({ role: m.role, content: m.content, model: m.model, sources: Array.isArray(m.sources) ? m.sources : undefined })),
  };
}

const base = () => window.location.origin + window.location.pathname;

export type ShareResult = { url: string };

export async function createShare(conv: Conversation): Promise<ShareResult> {
  return { url: `${base()}#/p/${await encodeEmbedded(toPayload(conv))}` };
}

export function parseShareHash(hash: string): { value: string } | null {
  const m = /^#\/p\/(.+)$/.exec(hash);
  return m ? { value: m[1] } : null;
}

export async function loadShared(ref: { value: string }): Promise<SharePayload | null> {
  return decodeEmbedded(ref.value);
}
