import { Fragment, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { copyText } from "../lib/utils";
import hljs from "highlight.js/lib/common";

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

function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = useState(false);
  // highlight.js kaynak metni kaçışlayarak HTML üretir.
  const language = hljs.getLanguage(lang) ? lang : "";
  const html = language ? hljs.highlight(code, { language }).value : null;
  return (
    <div className="my-4 overflow-hidden rounded-2xl border border-line bg-side">
      <div className="flex items-center justify-between px-4 py-2 text-xs text-muted">
        <span className="font-medium">{lang || "kod"}</span>
        <button
          onClick={async () => {
            if (await copyText(code)) {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition hover:bg-hover hover:text-fg"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Kopyalandı" : "Kopyala"}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 pb-4 text-[13px] leading-relaxed">
        {html === null ? (
          <code className="font-mono">{code}</code>
        ) : (
          <code className="hljs font-mono" dangerouslySetInnerHTML={{ __html: html }} />
        )}
      </pre>
    </div>
  );
}

type Block =
  | { t: "code"; lang: string; code: string }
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
      i++;
      blocks.push({ t: "code", lang: fence[1], code: buf.join("\n") });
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

export function Markdown({ text }: { text: string }) {
  const blocks = parse(text);
  return (
    <div className="text-[15px] leading-7">
      {blocks.map((b, idx) => {
        const k = `b${idx}`;
        switch (b.t) {
          case "code":
            return <CodeBlock key={k} code={b.code} lang={b.lang} />;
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
