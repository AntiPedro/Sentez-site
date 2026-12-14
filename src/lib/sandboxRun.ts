import type { CodeFile } from "./codeBlocks";

export type ConsoleLine = { kind: "log" | "error" | "info" | "result"; text: string };

const esc = (s: string) => s.replace(/<\/script/gi, "<\\/script");

/** Konsolu yakalayıp üst pencereye postMessage ile gönderen ortak betik */
const BRIDGE = `
const __send = (kind, text) => parent.postMessage({ sentez: true, kind, text }, "*");
const __fmt = (v) => { try { if (typeof v === "string") return v; if (v instanceof Error) return v.stack || String(v); return typeof v === "object" ? JSON.stringify(v, null, 2) : String(v); } catch { return String(v); } };
for (const k of ["log", "info", "warn", "error"]) {
  const kind = k === "error" ? "error" : k === "warn" ? "info" : "log";
  console[k] = (...a) => __send(kind, a.map(__fmt).join(" "));
}
addEventListener("error", (e) => __send("error", e.message + (e.lineno ? " (satır " + e.lineno + ")" : "")));
addEventListener("unhandledrejection", (e) => __send("error", __fmt(e.reason)));
`;

/** JavaScript: izole iframe içinde çalışır, console.log çıktısı panele düşer. */
export function buildJsRunDoc(files: CodeFile[]): string {
  const js = files.filter((f) => f.lang === "js" || f.lang === "javascript");
  const code = js.map((f) => `// ${f.path}\n${f.code}`).join("\n\n");
  return `<!doctype html><body><script>${BRIDGE}
(async () => { try { await (async () => {\n${esc(code)}\n})(); __send("done", ""); } catch (e) { __send("error", __fmt(e)); __send("done", ""); } })();
</script></body>`;
}
