import type { Attachment } from "../types";

/** Belgeden soru sorma: dosyadan metin çıkarır ve soruyla ilgili parçaları seçer. */

const MAX_CHARS = 120_000;

const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|xml|html?|css|jsx?|tsx?|py|java|c|cpp|h|cs|go|rs|php|rb|sql|ya?ml|toml|ini|log|sh|bat|srt|vtt|tex|rtf)$/i;

export function isDocument(file: { name: string; type: string }): boolean {
  if (file.type.startsWith("image/")) return false;
  return (
    file.type.startsWith("text/") ||
    file.type === "application/pdf" ||
    file.type === "application/json" ||
    file.type.includes("wordprocessingml") ||
    TEXT_EXT.test(file.name) ||
    /\.(pdf|docx)$/i.test(file.name)
  );
}

async function pdfText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  let total = 0;
  for (let i = 1; i <= doc.numPages && total < MAX_CHARS; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const line = content.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "")).join("");
    pages.push(`[Sayfa ${i}]\n${line.trim()}`);
    total += line.length;
  }
  await doc.cleanup();
  return pages.join("\n\n");
}

async function docxText(file: File): Promise<string> {
  const mammoth = await import("mammoth");
  const res = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return res.value;
}

/** Metin çıkarılamazsa null döner. */
export async function extractText(file: File): Promise<Pick<Attachment, "text" | "truncated"> | null> {
  try {
    let text = "";
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) text = await pdfText(file);
    else if (file.type.includes("wordprocessingml") || /\.docx$/i.test(file.name)) text = await docxText(file);
    else text = await file.text();
    text = text.replace(/\u0000/g, "").trim();
    if (!text) return null;
    const truncated = text.length > MAX_CHARS;
    return { text: truncated ? text.slice(0, MAX_CHARS) : text, truncated };
  } catch {
    return null;
  }
}

/* ───────────── Basit alaka puanlı parça seçimi ───────────── */

const STOP = new Set(
  "ve veya ile için bu şu bir da de mi mı mu mü ne nasıl neden kim hangi kaç gibi olan olarak daha çok en the a an of to in is are and or for what how why who which this that with".split(" "),
);

function terms(s: string): string[] {
  return s
    .toLocaleLowerCase("tr")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map((w) => w.slice(0, 6)); // kaba kök (Türkçe ekler için)
}

function chunk(text: string, size = 1400): string[] {
  const paras = text.split(/\n{2,}|(?<=[.!?])\s{2,}/);
  const out: string[] = [];
  let cur = "";
  for (const p of paras) {
    if ((cur + "\n\n" + p).length > size && cur) {
      out.push(cur);
      cur = p;
    } else cur = cur ? cur + "\n\n" + p : p;
    while (cur.length > size * 1.6) {
      out.push(cur.slice(0, size));
      cur = cur.slice(size);
    }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Belgelerden, soruyla en ilgili parçaları (sıralarını bozmadan) seçer.
 * Belge kısaysa tamamı verilir.
 */
export function buildDocumentContext(docs: Attachment[], question: string, budget = 14_000): string {
  const withText = docs.filter((d) => d.text);
  if (!withText.length) return "";
  const total = withText.reduce((n, d) => n + (d.text?.length ?? 0), 0);
  const q = new Set(terms(question));
  const parts = withText.map((d) => {
    const text = d.text!;
    if (total <= budget) return `<belge adı="${d.name}">\n${text}\n</belge>`;
    const share = Math.floor(budget * (text.length / total));
    const chunks = chunk(text);
    const scored = chunks.map((c, i) => {
      const t = terms(c);
      let score = 0;
      for (const w of t) if (q.has(w)) score++;
      return { c, i, score: score / Math.sqrt(t.length + 20) + (i === 0 ? 0.05 : 0) };
    });
    const picked: typeof scored = [];
    let used = 0;
    for (const s of [...scored].sort((a, b) => b.score - a.score)) {
      if (used + s.c.length > share && picked.length) continue;
      picked.push(s);
      used += s.c.length;
      if (used >= share) break;
    }
    picked.sort((a, b) => a.i - b.i);
    return `<belge adı="${d.name}" not="uzun belgeden ilgili bölümler">\n${picked.map((p) => p.c).join("\n[…]\n")}\n</belge>`;
  });
  return parts.join("\n\n");
}
