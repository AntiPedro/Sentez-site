import { useEffect, useRef, useState } from "react";
import { Download, PanelRight, Share2 } from "lucide-react";
import type { Conversation } from "../types";

const BUTTON = "flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-150 hover:bg-surface";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fileBase = (c: Conversation) => c.title.replace(/[\\/:*?"<>|…]+/g, "").trim() || "sohbet";

function save(name: string, data: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function toMarkdown(chat: Conversation) {
  const body = chat.messages.map((m) => `## ${m.role === "user" ? "Sen" : "Sentez"}\n\n${m.content}`).join("\n\n");
  return `# ${chat.title}\n\n${body}\n`;
}

function toJSON(chat: Conversation) {
  const out = {
    title: chat.title,
    createdAt: new Date(chat.createdAt).toISOString(),
    messages: chat.messages.map((m) => ({
      role: m.role,
      content: m.content,
      model: m.model,
      createdAt: new Date(m.createdAt).toISOString(),
    })),
  };
  return JSON.stringify(out, null, 2);
}

/** Yazdırma penceresi açar; "PDF olarak kaydet" seçilir. Sunucu gerekmez. */
function toPDF(chat: Conversation) {
  const rows = chat.messages
    .map(
      (m) =>
        `<section><h2>${m.role === "user" ? "Sen" : "Sentez"}</h2><div>${esc(m.content)}</div></section>`,
    )
    .join("");
  const html = `<!doctype html><html lang="tr"><meta charset="utf-8"><title>${esc(chat.title)}</title>
<style>body{font:14px/1.65 system-ui,sans-serif;max-width:720px;margin:32px auto;padding:0 20px;color:#111}
h1{font-size:22px}h2{font-size:12px;margin:22px 0 4px;color:#666;font-weight:600}
section div{white-space:pre-wrap;word-break:break-word}</style>
<h1>${esc(chat.title)}</h1>${rows}`;
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0";
  frame.srcdoc = html;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000);
  };
  document.body.appendChild(frame);
}

export function HeaderActions({ chat, onShare, onCode, codeOpen }: { chat?: Conversation; onShare?: () => void; onCode?: () => void; codeOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!chat?.messages.length) return null;

  const items = [
    { label: "Markdown (.md)", run: () => save(`${fileBase(chat)}.md`, toMarkdown(chat), "text/markdown;charset=utf-8") },
    { label: "JSON (.json)", run: () => save(`${fileBase(chat)}.json`, toJSON(chat), "application/json") },
    { label: "PDF olarak yazdır", run: () => toPDF(chat) },
  ];

  return (
    <>
    {onCode && (
      <button onClick={onCode} aria-label="Kod panelini aç/kapat" aria-pressed={codeOpen} title="Kod paneli" className={`${BUTTON} ${codeOpen ? "bg-surface" : ""}`}>
        <PanelRight size={18} />
      </button>
    )}
    {onShare && (
      <button onClick={onShare} aria-label="Sohbeti paylaş" title="Paylaş" className={BUTTON}>
        <Share2 size={18} />
      </button>
    )}
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Sohbeti indir"
        aria-expanded={open}
        title="Sohbeti indir"
        className={BUTTON}
      >
        <Download size={18} />
      </button>
      {open && (
        <div className="animate-fade-in absolute right-0 top-full z-30 mt-2 w-52 rounded-2xl border border-line bg-panel p-1.5 shadow-[var(--c-shadow)]">
          {items.map((it) => (
            <button
              key={it.label}
              onClick={() => {
                it.run();
                setOpen(false);
              }}
              className="flex w-full items-center rounded-xl px-3 py-2 text-left text-sm hover:bg-hover"
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
    </>
  );
}
