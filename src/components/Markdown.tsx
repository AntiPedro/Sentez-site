import { Fragment, useContext, useEffect, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, ChevronUp, Copy, Download, Eye, FileCode2, Loader2, PanelRightOpen, WrapText } from "lucide-react";
import type { HLJSApi } from "highlight.js";
import { copyText } from "../lib/utils";
import { cn } from "../utils/cn";
import { CodePanelContext } from "../lib/codePanel";
import { extractCodeBlocks } from "../lib/codeBlocks";

/** highlight.js ilk kod bloğunda yüklenir; açılış paketini küçük tutar. */
let hljsPromise: Promise<HLJSApi> | null = null;
const loadHljs = () => (hljsPromise ??= import("highlight.js/lib/common").then((m) => m.default));

function useHljs() {
  const [hljs, setHljs] = useState<HLJSApi | null>(null);
  useEffect(() => {
    let alive = true;
    loadHljs().then((h) => alive && setHljs(h));
    return () => {
      alive = false;
    };
  }, []);
  return hljs;
}

const EXT: Record<string, string> = {
  javascript: "js", js: "js", typescript: "ts", ts: "ts", tsx: "tsx", jsx: "jsx", python: "py", py: "py",
  html: "html", css: "css", json: "json", bash: "sh", sh: "sh", shell: "sh", sql: "sql", java: "java",
  c: "c", cpp: "cpp", csharp: "cs", go: "go", rust: "rs", php: "php", ruby: "rb", yaml: "yml", yml: "yml",
  markdown: "md", md: "md", xml: "xml", svg: "svg", kotlin: "kt", swift: "swift",
};
const PREVIEWABLE = new Set(["html", "svg"]);
const COLLAPSE_AFTER = 24;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|\[[^\]\n]+\]\([^)\s]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyPrefix}-${i++}`;
    if (tok.startsWith("`")) {
      out.push(
        <code key={key} className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[0.88em]">
          {tok.slice(1, -1)}
        </code>,
      );
    } else if (tok.startsWith("**") || tok.startsWith("__")) {
      out.push(
        <strong key={key} className="font-semibold">
          {renderInline(tok.slice(2, -2), key)}
        </strong>,
      );
    } else if (tok.startsWith("*")) {
      out.push(<em key={key}>{renderInline(tok.slice(1, -1), key)}</em>);
    } else {
      const lm = /\[([^\]]+)\]\(([^)\s]+)\)/.exec(tok);
      if (lm) {
        out.push(
          <a
            key={key}
            href={lm[2]}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4 decoration-muted hover:decoration-fg"
          >
            {lm[1]}
          </a>,
        );
      }
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Renklendirilmiş kod (yan panelde de kullanılır). */
export function HighlightedCode({ code, lang, wrap }: { code: string; lang: string; wrap?: boolean }) {
  const hljs = useHljs();
  const language = hljs?.getLanguage(lang) ? lang : "";
  const html = hljs && language ? hljs.highlight(code, { language }).value : null;
  return (
    <pre className={cn("px-4 py-3 text-[13px] leading-relaxed", wrap ? "whitespace-pre-wrap break-words" : "overflow-x-auto")}>
      {html === null ? (
        <code className="font-mono">{code}</code>
      ) : (
        <code className="hljs font-mono" dangerouslySetInnerHTML={{ __html: html }} />
      )}
    </pre>
  );
}

function CodeBlock({ code, lang, onOpenPanel }: { code: string; lang: string; onOpenPanel?: () => void }) {
  const [copied, setCopied] = useState(false);
  const [wrap, setWrap] = useState(false);
  const [preview, setPreview] = useState(false);
  const lines = code.split("\n").length;
  const collapsible = lines > COLLAPSE_AFTER;
  const [expanded, setExpanded] = useState(false);
  const hljs = useHljs();
  const key = lang.toLowerCase();
  // highlight.js kaynak metni kaçışlayarak HTML üretir.
  const language = hljs?.getLanguage(lang) ? lang : "";
  const html = hljs && language ? hljs.highlight(code, { language }).value : null;
  const canPreview = PREVIEWABLE.has(key);
  const btn = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition hover:bg-hover hover:text-fg";

  const save = () => {
    const url = URL.createObjectURL(new Blob([code], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `kod.${EXT[key] ?? "txt"}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const doc = key === "svg" ? `<!doctype html><body style="margin:0;display:grid;place-items:center;min-height:100vh">${code}</body>` : code;

  return (
    <div className="my-4 overflow-hidden rounded-2xl border border-line bg-side">
      <div className="flex items-center justify-between px-4 py-2 text-xs text-muted">
        <span className="font-medium">{lang || "kod"}</span>
        <div className="flex items-center gap-0.5">
          {canPreview && (
            <button onClick={() => setPreview((v) => !v)} className={btn} aria-pressed={preview}>
              <Eye size={13} />
              {preview ? "Kod" : "Önizle"}
            </button>
          )}
          {onOpenPanel && (
            <button onClick={onOpenPanel} className={btn} title="Yan panelde aç">
              <PanelRightOpen size={13} />
              <span className="max-sm:hidden">Yan panel</span>
            </button>
          )}
          {!preview && (
            <button onClick={() => setWrap((v) => !v)} className={cn(btn, wrap && "text-fg")} aria-pressed={wrap} title="Satırları kaydır">
              <WrapText size={13} />
            </button>
          )}
          <button onClick={save} className={btn} title="Dosya olarak indir">
            <Download size={13} />
          </button>
          <button
            onClick={async () => {
              if (await copyText(code)) {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }
            }}
            className={btn}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? "Kopyalandı" : "Kopyala"}
          </button>
        </div>
      </div>
      {preview ? (
        <iframe
          title="Önizleme"
          sandbox="allow-scripts"
          srcDoc={doc}
          className="block h-96 w-full border-t border-line bg-white"
        />
      ) : (
        <>
          <pre
            className={cn(
              "px-4 pb-4 text-[13px] leading-relaxed",
              wrap ? "whitespace-pre-wrap break-words" : "overflow-x-auto",
              collapsible && !expanded && "max-h-[30rem] overflow-y-hidden",
            )}
          >
            {html === null ? (
              <code className="font-mono">{code}</code>
            ) : (
              <code className="hljs font-mono" dangerouslySetInnerHTML={{ __html: html }} />
            )}
          </pre>
          {collapsible && (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 border-t border-line py-2 text-xs text-muted transition hover:bg-hover hover:text-fg"
            >
              {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              {expanded ? "Daralt" : `Tümünü göster (${lines} satır)`}
            </button>
          )}
        </>
      )}
    </div>
  );
}

const LANG_LABEL: Record<string, string> = {
  html: "HTML", css: "CSS", js: "JavaScript", javascript: "JavaScript", ts: "TypeScript", typescript: "TypeScript",
  tsx: "TSX", jsx: "JSX", py: "Python", python: "Python", json: "JSON", sh: "Shell", bash: "Shell", sql: "SQL",
  svg: "SVG", md: "Markdown", markdown: "Markdown", java: "Java", go: "Go", rust: "Rust", php: "PHP",
};

/** Sohbette kod yerine gösterilen dosya kartı; tıklayınca kod sağ panelde açılır. */
function FileCard({ name, lang, lines, writing, active, onOpen }: { name: string; lang: string; lines: number; writing: boolean; active: boolean; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className={cn(
        "group my-3 flex w-full max-w-md items-center gap-3 rounded-2xl border bg-side px-3.5 py-3 text-left transition-colors hover:bg-hover",
        active ? "border-fg/40" : "border-line",
      )}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface ring-1 ring-line">
        {writing ? <Loader2 size={18} className="animate-spin text-muted" /> : <FileCode2 size={18} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span className="block truncate text-xs text-muted">
          {LANG_LABEL[lang.toLowerCase()] ?? (lang || "Kod")} · {writing ? "yazılıyor…" : `${lines} satır`}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1 text-xs text-muted transition-colors group-hover:text-fg">
        <span className="max-sm:hidden">{active ? "Açık" : "Aç"}</span>
        {active ? <PanelRightOpen size={15} /> : <ChevronRight size={15} />}
      </span>
    </button>
  );
}

type Block =
  | { t: "code"; lang: string; code: string; open: boolean }
  | { t: "h"; level: number; text: string }
  | { t: "ul" | "ol"; items: string[] }
  | { t: "quote"; text: string }
  | { t: "hr" }
  | { t: "table"; head: string[]; align: ("left" | "center" | "right")[]; rows: string[][] }
  | { t: "p"; text: string };

/** "| a | b |" satırını hücrelere böler (kod içindeki ve \\| ile kaçışlanan çizgiler bölmez). */
function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|(?=(?:[^`]*`[^`]*`)*[^`]*$)/)
    .map((c) => c.trim().replace(/\\\|/g, "|"));
}

const isDivider = (line = "") => line.includes("|") && cells(line).every((c) => /^:?-+:?$/.test(c));
const startsTable = (lines: string[], i: number) => lines[i].includes("|") && isDivider(lines[i + 1]);

function parse(src: string): Block[] {
  const lines = src.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = /^```\s*([\w+-]*)\s*$/.exec(line);
    if (fence) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) buf.push(lines[i++]);
      const open = i >= lines.length;
      i++;
      blocks.push({ t: "code", lang: fence[1], code: buf.join("\n"), open });
      continue;
    }
    if (startsTable(lines, i)) {
      const head = cells(line);
      const align = cells(lines[i + 1]).map((c) =>
        c.endsWith(":") ? (c.startsWith(":") ? ("center" as const) : ("right" as const)) : ("left" as const),
      );
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) rows.push(cells(lines[i++]));
      blocks.push({ t: "table", head, align, rows });
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      blocks.push({ t: "h", level: h[1].length, text: h[2] });
      i++;
      continue;
    }
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      blocks.push({ t: "hr" });
      i++;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
      blocks.push({ t: "quote", text: buf.join(" ") });
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*+]\s+/, ""));
      blocks.push({ t: "ul", items });
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ""));
      blocks.push({ t: "ol", items });
      continue;
    }
    const buf: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !startsTable(lines, i) &&
      !/^```/.test(lines[i]) &&
      !/^#{1,4}\s/.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i])
    ) {
      buf.push(lines[i++]);
    }
    blocks.push({ t: "p", text: buf.join("\n") });
  }
  return blocks;
}

export function Markdown({ text, messageId }: { text: string; messageId?: string }) {
  const blocks = parse(text);
  const panel = useContext(CodePanelContext);
  const useCards = !!(panel && messageId);
  const files = useCards ? extractCodeBlocks(text) : [];
  let codeIndex = 0;
  return (
    <div className="text-[15px] leading-7">
      {blocks.map((b, idx) => {
        const k = `b${idx}`;
        switch (b.t) {
          case "code":
          {
            const index = codeIndex++;
            if (useCards && files[index]) {
              const f = files[index];
              return (
                <FileCard
                  key={k}
                  name={f.name}
                  lang={f.lang}
                  lines={b.code ? b.code.split("\n").length : 0}
                  writing={b.open}
                  active={panel!.active?.msgId === messageId && panel!.active.file === index}
                  onOpen={() => panel!.open(messageId!, index)}
                />
              );
            }
            return (
              <CodeBlock
                key={k}
                code={b.code}
                lang={b.lang}
                onOpenPanel={panel && messageId ? () => panel.open(messageId, index) : undefined}
              />
            );
          }
          case "h": {
            const cls =
              b.level <= 2
                ? "mt-6 mb-2 text-xl font-semibold tracking-tight"
                : "mt-5 mb-2 text-[17px] font-semibold tracking-tight";
            return (
              <div key={k} role="heading" aria-level={b.level} className={cls}>
                {renderInline(b.text, k)}
              </div>
            );
          }
          case "ul":
            return (
              <ul key={k} className="my-3 space-y-1.5 pl-5">
                {b.items.map((it, j) => (
                  <li key={j} className="list-disc marker:text-muted">
                    {renderInline(it, `${k}-${j}`)}
                  </li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={k} className="my-3 space-y-1.5 pl-5">
                {b.items.map((it, j) => (
                  <li key={j} className="list-decimal marker:text-muted">
                    {renderInline(it, `${k}-${j}`)}
                  </li>
                ))}
              </ol>
            );
          case "quote":
            return (
              <blockquote key={k} className="my-4 rounded-2xl bg-surface px-4 py-3 text-muted">
                {renderInline(b.text, k)}
              </blockquote>
            );
          case "table":
            return (
              <div key={k} className="my-4 overflow-x-auto rounded-2xl border border-line">
                <table className="w-full border-collapse text-sm leading-6">
                  <thead className="bg-side">
                    <tr>
                      {b.head.map((c, j) => (
                        <th key={j} style={{ textAlign: b.align[j] }} className="px-4 py-2.5 font-semibold">
                          {renderInline(c, `${k}-h${j}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((row, r) => (
                      <tr key={r} className="border-t border-line">
                        {b.head.map((_, j) => (
                          <td key={j} style={{ textAlign: b.align[j] }} className="px-4 py-2.5 align-top">
                            {renderInline(row[j] ?? "", `${k}-${r}-${j}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "hr":
            return <hr key={k} className="my-5 border-line" />;
          default:
            return (
              <p key={k} className="my-3 first:mt-0 whitespace-pre-wrap">
                {b.text.split("\n").map((ln, j, arr) => (
                  <Fragment key={j}>
                    {renderInline(ln, `${k}-${j}`)}
                    {j < arr.length - 1 && <br />}
                  </Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}
