import type { ApiModel } from "../types";
import { API_BASE } from "./api";

export { API_BASE };

export const FALLBACK_MODELS: ApiModel[] = [
  { id: "sentez-flow-1", owned_by: "sentez" },
  { id: "sentez-flow-2", owned_by: "sentez" },
  { id: "sentez-flow-3", owned_by: "sentez" },
  { id: "sentez-wave-1", owned_by: "sentez" },
  { id: "sentez-wave-2", owned_by: "sentez" },
  { id: "sentez-snap-1", owned_by: "sentez" },
  { id: "sentez-snap-2", owned_by: "sentez" },
  { id: "fotosentez-1", owned_by: "sentez", type: "image" },
];

/* ───────────── NVIDIA NIM modu ─────────────
 * Modeller Sentez markasıyla görünür; isteklerde gerçek NIM kimliğine (NIM_REAL) çevrilir.
 * Kimlikler build.nvidia.com kataloğundan (Aralık 2026); ücretsiz uç noktalar ağırlıkta. */

/** NIM modunda seçilebilir modeller. Görsel üretimi (Foto) NIM'de yok → listede değil. */
export const NIM_MODELS: ApiModel[] = [
  { id: "sentez-snap-1", owned_by: "sentez" },
  { id: "sentez-snap-2", owned_by: "sentez" },
  { id: "sentez-flow-1", owned_by: "sentez" },
  { id: "sentez-flow-2", owned_by: "sentez" },
  { id: "sentez-flow-3", owned_by: "sentez" },
  { id: "sentez-wave-1", owned_by: "sentez" },
  { id: "sentez-wave-2", owned_by: "sentez" },
];

/** Sentez model kimliği → gerçek NVIDIA NIM model kimliği. */
export const NIM_REAL: Record<string, string> = {
  "sentez-snap-1": "nvidia/nemotron-3.5-lightning-30b-a3b", // hızlı ve dengeli
  "sentez-snap-2": "nvidia/nemotron-3.5-bolt-e4b", // en hızlı, kompakt
  "sentez-flow-1": "z-ai/glm-5.3-flash", // genel amaçlı, hızlı
  "sentez-flow-2": "minimaxai/minimax-m3.1-flash", // genel amaçlı, hızlı
  "sentez-flow-3": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning", // muhakeme eden
  "sentez-wave-1": "nvidia/nemotron-3.5-super-vl-120b-a12b", // çok modlu + muhakeme (1M bağlam)
  "sentez-wave-2": "qwen/qwen4-35b-a3b", // Qwen 35B: çok modlu, muhakeme + araç (1M bağlam)
};

/** İstek atılacak gerçek model kimliği (NIM modunda). */
export function realModelId(provider: string | undefined, id: string): string {
  return provider === "nvidia" ? NIM_REAL[id] ?? id : id;
}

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

/** "sentez-wave-1" -> "Wave 1", "fotosentez-1" -> "Foto 1" (marka öneki olmadan). */
export function prettyName(id: string) {
  return id
    .replace(/^sentez-/, "")
    .replace(/^fotosentez/, "foto")
    .split("-")
    .filter(Boolean)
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

export function modelThinks(id: string) {
  return modelFamily(id) === "wave" || id === "sentez-flow-3";
}
