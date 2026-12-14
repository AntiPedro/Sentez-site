import type { Source } from "../types";

/**
 * Web araması. Tavily anahtarı varsa onu, yoksa Vikipedi'yi (tr + en) kullanır.
 * Her ikisi de tarayıcıdan doğrudan çağrılabilir (CORS açık).
 */

async function tavily(query: string, key: string, signal: AbortSignal): Promise<Source[]> {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, max_results: 5, search_depth: "basic" }),
  });
  if (!res.ok) throw new Error(`tavily ${res.status}`);
  const j = (await res.json()) as { results?: { title?: string; url?: string; content?: string }[] };
  return (j.results ?? [])
    .filter((r) => r.url)
    .map((r) => ({ title: r.title || r.url!, url: r.url!, snippet: (r.content ?? "").slice(0, 600) }));
}

const strip = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

async function wikipedia(query: string, lang: "tr" | "en", signal: AbortSignal): Promise<Source[]> {
  const base = `https://${lang}.wikipedia.org/w/api.php`;
  // Tek istekte arama + sayfa girişleri (extract)
  const url =
    `${base}?action=query&format=json&origin=*&generator=search&gsrlimit=4&gsrsearch=${encodeURIComponent(query)}` +
    `&prop=extracts|info&exintro=1&explaintext=1&exchars=700&inprop=url`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`wiki ${res.status}`);
  const j = (await res.json()) as {
    query?: { pages?: Record<string, { title: string; extract?: string; fullurl?: string; index?: number }> };
  };
  return Object.values(j.query?.pages ?? {})
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .filter((p) => p.extract)
    .map((p) => ({
      title: `${p.title} — Vikipedi${lang === "en" ? " (EN)" : ""}`,
      url: p.fullurl ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title)}`,
      snippet: strip(p.extract ?? "").replace(/\s+/g, " "),
    }));
}

export async function webSearch(query: string, tavilyKey: string, signal: AbortSignal): Promise<Source[]> {
  const q = query.replace(/\s+/g, " ").trim().slice(0, 300);
  if (!q) return [];
  if (tavilyKey.trim()) {
    try {
      const r = await tavily(q, tavilyKey.trim(), signal);
      if (r.length) return r;
    } catch (e) {
      if (signal.aborted) throw e;
    }
  }
  const [tr, en] = await Promise.allSettled([wikipedia(q, "tr", signal), wikipedia(q, "en", signal)]);
  if (signal.aborted) throw new DOMException("aborted", "AbortError");
  const out: Source[] = [];
  for (const r of [tr, en]) if (r.status === "fulfilled") out.push(...r.value);
  return out.slice(0, 6);
}

export function sourcesPrompt(sources: Source[]): string {
  if (!sources.length) {
    return "Web araması yapıldı ancak sonuç bulunamadı. Bunu kullanıcıya belirt ve bildiklerinle yanıtla.";
  }
  const list = sources.map((s, i) => `[${i + 1}] ${s.title}\n${s.url}\n${s.snippet}`).join("\n\n");
  return [
    `Aşağıda kullanıcının sorusu için bir web aramasının sonuçları var (bugünün tarihi: ${new Date().toLocaleDateString("tr-TR")}).`,
    "Yanıtında uygun olduğunda bu kaynaklara [1], [2] gibi numaralarla atıf yap. Kaynaklarda olmayan şeyi uydurma.",
    "",
    list,
  ].join("\n");
}
