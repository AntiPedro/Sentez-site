/** Metinde kapanmamış bir ``` bloğu var mı? (kod hâlâ yazılıyor demektir) */
export function hasOpenFence(text: string): boolean {
  let open = false;
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    if (open ? /^```\s*$/.test(line) : /^```\s*[\w+-]*\s*$/.test(line)) open = !open;
  }
  return open;
}

/** Mesajdaki kod bloklarını çıkarır ve "site" önizlemesi için birleştirir. */

/** name: dosya adı, path: klasörlü tam yol (proje dosyaları için) */
export type CodeFile = { lang: string; code: string; name: string; path: string };

const EXT: Record<string, string> = {
  javascript: "js", js: "js", typescript: "ts", ts: "ts", tsx: "tsx", jsx: "jsx", python: "py", py: "py",
  html: "html", css: "css", json: "json", bash: "sh", sh: "sh", shell: "sh", sql: "sql", java: "java",
  c: "c", cpp: "cpp", csharp: "cs", go: "go", rust: "rs", php: "php", ruby: "rb", yaml: "yml", yml: "yml",
  markdown: "md", md: "md", xml: "xml", svg: "svg", kotlin: "kt", swift: "swift",
};
const DEFAULT_NAME: Record<string, string> = { html: "index.html", css: "style.css", js: "script.js", javascript: "script.js", svg: "image.svg" };

export const extFor = (lang: string) => EXT[lang.toLowerCase()] ?? "txt";

/** Markdown bileşeniyle aynı sırada kod bloklarını verir (akış sırasında kapanmamış blok da dahil). */
export function extractCodeBlocks(text: string): CodeFile[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const raw: { lang: string; code: string; before: string }[] = [];
  let i = 0;
  while (i < lines.length) {
    const fence = /^```\s*([\w+-]*)\s*$/.exec(lines[i]);
    if (!fence) {
      i++;
      continue;
    }
    const buf: string[] = [];
    let b = i - 1;
    while (b >= 0 && !lines[b].trim()) b--;
    const before = b >= 0 ? lines[b] : "";
    i++;
    while (i < lines.length && !/^```\s*$/.test(lines[i])) buf.push(lines[i++]);
    i++;
    raw.push({ lang: fence[1], code: buf.join("\n"), before });
  }
  const used = new Map<string, number>();
  const FILE_RE = /^[\w@.-]+(?:\/[\w@.-]+)*\.[a-z0-9]{1,6}$/i;
  return raw.map((b) => {
    const key = b.lang.toLowerCase();
    const first = b.code.split("\n", 1)[0] ?? "";
    let hinted = /^\s*(?:<!--|\/\/|\/\*|#)\s*(?:dosya|file|filename)?:?\s*([\w@./-]+\.[a-z0-9]{1,6})\b/i.exec(first)?.[1];
    if (!hinted) {
      // Kodun üstündeki satırda `src/App.jsx` / **package.json** / ### dosya.js gibi bir ad varsa onu kullan
      const m = /^\s*(?:#{1,6}\s*|\*\*|\d+\.\s*)?(?:dosya:?\s*|file:?\s*)?[`*]*([\w@./-]+)[`*]*\s*:?\**\s*$/i.exec(b.before);
      if (m && FILE_RE.test(m[1])) hinted = m[1];
    }
    let path = (hinted ?? DEFAULT_NAME[key] ?? `kod.${extFor(key)}`).replace(/^\.?\//, "");
    const n = (used.get(path) ?? 0) + 1;
    used.set(path, n);
    if (n > 1) path = path.replace(/(\.[^.]*)?$/, `-${n}$1`);
    return { lang: key, code: b.code, name: path.split("/").pop() as string, path };
  });
}

const isHtml = (f: CodeFile) =>
  f.lang === "html" || /^\s*(<!doctype html|<html[\s>])/i.test(f.code);

export function canPreview(files: CodeFile[]): boolean {
  return files.some((f) => isHtml(f) || f.lang === "svg");
}

export function firstPreviewIndex(files: CodeFile[]): number {
  const i = files.findIndex(isHtml);
  return i >= 0 ? i : Math.max(0, files.findIndex((f) => f.lang === "svg"));
}

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** HTML + CSS + JS bloklarını tek bir belgeye birleştirir. */
export function buildPreviewDoc(files: CodeFile[]): string | null {
  const html = files.find(isHtml);
  if (!html) {
    const svg = files.find((f) => f.lang === "svg");
    return svg
      ? `<!doctype html><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#fff">${svg.code}</body>`
      : null;
  }
  let doc = html.code;
  const css = files.filter((f) => f.lang === "css");
  const js = files.filter((f) => f.lang === "js" || f.lang === "javascript");
  let leftoverCss = "";
  for (const f of css) {
    const re = new RegExp(`<link[^>]*href=["'][^"']*${escRe(f.name)}["'][^>]*>`, "i");
    if (re.test(doc)) doc = doc.replace(re, () => `<style>\n${f.code}\n</style>`);
    else leftoverCss += `<style>\n${f.code}\n</style>\n`;
  }
  let leftoverJs = "";
  for (const f of js) {
    const re = new RegExp(`<script[^>]*src=["'][^"']*${escRe(f.name)}["'][^>]*>\\s*</script>`, "i");
    if (re.test(doc)) doc = doc.replace(re, () => `<script>\n${f.code.replace(/<\/script/gi, "<\\/script")}\n</script>`);
    else leftoverJs += `<script>\n${f.code.replace(/<\/script/gi, "<\\/script")}\n</script>\n`;
  }
  if (leftoverCss) doc = /<\/head>/i.test(doc) ? doc.replace(/<\/head>/i, () => `${leftoverCss}</head>`) : leftoverCss + doc;
  if (leftoverJs) doc = /<\/body>/i.test(doc) ? doc.replace(/<\/body>/i, () => `${leftoverJs}</body>`) : doc + leftoverJs;
  return doc;
}

export function downloadText(name: string, text: string, type = "text/plain;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Wasmer sandbox'ında çalıştırılabilen diller. */
export type RunLang = "python" | "js" | "sh" | "php";
const RUN_LANG: Record<string, RunLang> = {
  python: "python", py: "python", javascript: "js", js: "js", mjs: "js", node: "js",
  bash: "sh", sh: "sh", shell: "sh", php: "php",
};

/** Dosyanın çalıştırma dili (HTML/SVG ve desteklenmeyen diller için null). */
export function runLangOf(f: CodeFile): RunLang | null {
  if (isHtml(f)) return null;
  const byLang = RUN_LANG[f.lang.toLowerCase()];
  if (byLang) return byLang;
  const ext = f.path.split(".").pop()?.toLowerCase() ?? "";
  return RUN_LANG[ext] ?? null;
}

/** Çalıştırılabilen dosyalar (indeksleriyle). */
export function runnableFiles(files: CodeFile[]): { file: CodeFile; lang: RunLang }[] {
  return files.flatMap((file) => {
    const lang = runLangOf(file);
    return lang ? [{ file, lang }] : [];
  });
}

/** Tüm dosyaları klasör yapısıyla ZIP olarak indirir (jszip tembel yüklenir). */
export async function downloadZip(files: CodeFile[], name = "proje.zip") {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const f of files) zip.file(f.path, f.code);
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
