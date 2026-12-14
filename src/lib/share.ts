import type { SupabaseClient } from "@supabase/supabase-js";
import type { Conversation, Source } from "../types";
import { uid } from "./utils";

/** Sohbet paylaşımı: Supabase varsa kısa bağlantı, yoksa verinin kendisini taşıyan bağlantı. */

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
        content: m.content.replace(/<memory>[\s\S]*?<\/memory>/g, "").trim(),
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

export type ShareResult = { url: string; embedded: boolean; shareId?: string };

export async function createShare(
  conv: Conversation,
  client: SupabaseClient | null,
  userId: string | null,
): Promise<ShareResult> {
  const payload = toPayload(conv);
  if (client && userId) {
    const id = uid().replace(/[^a-z0-9]/gi, "").slice(0, 10) + Date.now().toString(36).slice(-3);
    const { error } = await client.from("sentez_shares").insert({ id, title: payload.title, data: payload });
    if (!error) return { url: `${base()}#/s/${id}`, embedded: false, shareId: id };
  }
  return { url: `${base()}#/p/${await encodeEmbedded(payload)}`, embedded: true };
}

export async function revokeShare(client: SupabaseClient | null, shareId: string): Promise<boolean> {
  if (!client) return false;
  const { error } = await client.from("sentez_shares").delete().eq("id", shareId);
  return !error;
}

export function parseShareHash(hash: string): { kind: "s" | "p"; value: string } | null {
  const m = /^#\/([sp])\/(.+)$/.exec(hash);
  return m ? { kind: m[1] as "s" | "p", value: m[2] } : null;
}

export async function loadShared(
  ref: { kind: "s" | "p"; value: string },
  client: SupabaseClient | null,
): Promise<SharePayload | null> {
  if (ref.kind === "p") return decodeEmbedded(ref.value);
  if (!client) return null;
  const { data, error } = await client.from("sentez_shares").select("data").eq("id", ref.value).maybeSingle();
  if (error || !data) return null;
  return validate(data.data);
}
