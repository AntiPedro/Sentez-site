/** Mesajdaki kod bloklarını çıkarır ve "site" önizlemesi için birleştirir. */

export type CodeFile = { lang: string; code: string; name: string };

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
  const raw: { lang: string; code: string }[] = [];
  let i = 0;
  while (i < lines.length) {
    const fence = /^```\s*([\w+-]*)\s*$/.exec(lines[i]);
    if (!fence) {
      i++;
      continue;
    }
    const buf: string[] = [];
    i++;
    while (i < lines.length && !/^```\s*$/.test(lines[i])) buf.push(lines[i++]);
    i++;
    raw.push({ lang: fence[1], code: buf.join("\n") });
  }
  const used = new Map<string, number>();
  return raw.map((b) => {
    const key = b.lang.toLowerCase();
    const first = b.code.split("\n", 1)[0] ?? "";
    const hinted = /^\s*(?:<!--|\/\/|\/\*|#)\s*(?:dosya|file|filename)?:?\s*([\w./-]+\.[a-z0-9]{1,5})\b/i.exec(first)?.[1];
    let name = hinted?.split("/").pop() ?? DEFAULT_NAME[key] ?? `kod.${extFor(key)}`;
    const n = (used.get(name) ?? 0) + 1;
    used.set(name, n);
    if (n > 1) name = name.replace(/(\.[^.]*)?$/, `-${n}$1`);
    return { lang: key, code: b.code, name };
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
