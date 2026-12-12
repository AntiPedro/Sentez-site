import type { ApiModel } from "../types";

export const API_BASE = "https://sentez-api.vercel.app";

export const FALLBACK_MODELS: ApiModel[] = [
  { id: "sentez-flow-1", owned_by: "sentez" },
  { id: "sentez-flow-2", owned_by: "sentez" },
  { id: "sentez-flow-3", owned_by: "sentez" },
  { id: "sentez-wave-1", owned_by: "sentez" },
  { id: "sentez-wave-2", owned_by: "sentez" },
  { id: "sentez-snap-1", owned_by: "sentez" },
  { id: "fotosentez-1", owned_by: "sentez", type: "image" },
];

export async function fetchModels(signal?: AbortSignal): Promise<ApiModel[]> {
  const res = await fetch(`${API_BASE}/models`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const list = (json?.data ?? json) as ApiModel[];
  if (!Array.isArray(list) || list.length === 0) throw new Error("Boş model listesi");
  return list.filter((m) => m && typeof m.id === "string");
}

export function isImageModel(m?: ApiModel | null) {
  return !!m && (m.type === "image" || m.id.startsWith("foto"));
}

export function prettyName(id: string) {
  if (id.startsWith("fotosentez")) return id.replace("fotosentez", "FotoSentez").replace(/-/g, " ");
  return id
    .split("-")
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
}

export function modelFamily(id: string): "flow" | "wave" | "snap" | "foto" | "other" {
  if (id.includes("flow")) return "flow";
  if (id.includes("wave")) return "wave";
  if (id.includes("snap")) return "snap";
  if (id.startsWith("foto")) return "foto";
  return "other";
}

export function modelDescription(id: string) {
  switch (modelFamily(id)) {
    case "flow":
      return "Dengeli ve akıcı, günlük kullanım için";
    case "wave":
      return "Derin düşünür, adım adım muhakeme";
    case "snap":
      return "Çok hızlı, kısa ve net yanıtlar";
    case "foto":
      return "Yazdığından görsel üretir";
    default:
      return "Sentez modeli";
  }
}

export function modelThinks(id: string) {
  return modelFamily(id) === "wave" || id === "sentez-flow-3";
}
