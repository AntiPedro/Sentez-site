import { useEffect, useState } from "react";
import { Check, ChevronsUpDown, Copy, Download, FileText, Lightbulb, Pencil, RefreshCw, Trash2 } from "lucide-react";
import type { Message } from "../types";
import { Markdown } from "./Markdown";
import { copyText, downloadFile, formatSize } from "../lib/utils";
import { cn } from "../utils/cn";

type Props = {
  message: Message;
  busy: boolean;
  reasoningOpen: boolean;
  onEdit: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onRegenerate: (id: string) => void;
};

function ActionBtn({
  label,
  onClick,
  children,
  disabled,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-surface hover:text-fg disabled:opacity-40 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

function CopyBtn({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <ActionBtn
      label={ok ? "Kopyalandı" : "Kopyala"}
      onClick={async () => {
        if (await copyText(text)) {
          setOk(true);
          setTimeout(() => setOk(false), 1500);
        }
      }}
    >
      {ok ? <Check size={15} /> : <Copy size={15} />}
    </ActionBtn>
  );
}

function Reasoning({ text, streaming, defaultOpen }: { text: string; streaming: boolean; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => setOpen(defaultOpen), [defaultOpen]);
  return (
    <div className="mb-4 overflow-hidden rounded-2xl border border-line">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm transition-colors duration-150 hover:bg-surface"
      >
        <Lightbulb size={15} className="text-muted" />
        <span className={cn("flex-1 font-medium", streaming ? "shimmer-text" : "text-muted")}>
          {streaming ? "Düşünüyor…" : "Muhakeme"}
        </span>
        <ChevronsUpDown size={15} className={cn("text-muted transition-transform duration-300 ease-smooth", open && "rotate-180")} />
      </button>
      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-smooth",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div className="whitespace-pre-wrap border-t border-line bg-side px-4 py-3 text-[13px] leading-6 text-muted">
            {text || "…"}
          </div>
        </div>
      </div>
    </div>
  );
}

export function MessageItem({ message: m, busy, reasoningOpen, onEdit, onDelete, onRegenerate }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(m.content);

  if (m.role === "user") {
    return (
      <div className="group animate-msg-user flex flex-col items-end gap-1.5">
        {m.attachments && m.attachments.length > 0 && (
          <div className="flex max-w-[85%] flex-wrap justify-end gap-2">
            {m.attachments.map((a) =>
              a.dataUrl ? (
                <img key={a.id} src={a.dataUrl} alt={a.name} className="h-28 w-28 rounded-2xl object-cover ring-1 ring-line" />
              ) : (
                <div key={a.id} className="flex items-center gap-2 rounded-2xl bg-surface px-3 py-2">
                  <FileText size={16} />
                  <span className="max-w-[160px]">
                    <span className="block truncate text-xs font-medium">{a.name}</span>
                    <span className="block text-[11px] text-muted">{formatSize(a.size)}</span>
                  </span>
                </div>
              ),
            )}
          </div>
        )}

        {editing ? (
          <div className="w-full max-w-[85%] rounded-3xl border border-line bg-surface p-3">
            <textarea
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setEditing(false);
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (draft.trim()) {
                    setEditing(false);
                    onEdit(m.id, draft);
                  }
                }
              }}
              rows={Math.min(8, Math.max(2, draft.split("\n").length))}
              className="block w-full resize-none bg-transparent px-1 text-[15px] leading-6 outline-none"
            />
            <div className="mt-2 flex justify-end gap-2">
              <button
                onClick={() => setEditing(false)}
                className="rounded-full px-4 py-1.5 text-sm transition hover:bg-hover"
              >
                Vazgeç
              </button>
              <button
                disabled={!draft.trim()}
                onClick={() => {
                  setEditing(false);
                  onEdit(m.id, draft);
                }}
                className="rounded-full bg-ink px-4 py-1.5 text-sm text-ink-fg transition hover:opacity-85 disabled:opacity-40"
              >
                Kaydet ve gönder
              </button>
            </div>
          </div>
        ) : (
          m.content && (
            <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl bg-surface px-4 py-2.5 text-[15px] leading-6">
              {m.content}
            </div>
          )
        )}

        {!editing && (
          <div className="flex items-center opacity-0 transition focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100">
            <CopyBtn text={m.content} />
            <ActionBtn
              label="Düzenle"
              onClick={() => {
                setDraft(m.content);
                setEditing(true);
              }}
            >
              <Pencil size={15} />
            </ActionBtn>
            <ActionBtn label="Sil" onClick={() => onDelete(m.id)}>
              <Trash2 size={15} />
            </ActionBtn>
          </div>
        )}
      </div>
    );
  }

  const streaming = m.status === "streaming";
  const reasoningStreaming = streaming && m.reasoning !== undefined && !m.content;
  const waiting = streaming && !m.content && !m.reasoning;

  return (
    <div className="group animate-blur-in">
      {m.reasoning !== undefined && (m.reasoning || streaming) && (
        <Reasoning text={m.reasoning} streaming={reasoningStreaming} defaultOpen={reasoningOpen || reasoningStreaming} />
      )}

      {waiting && (
        <div className="flex h-8 items-center gap-1.5" aria-label="Yanıt hazırlanıyor">
          <span className="dot" />
          <span className="dot" style={{ animationDelay: "0.15s" }} />
          <span className="dot" style={{ animationDelay: "0.3s" }} />
        </div>
      )}

      {m.content && (
        <div className={cn(streaming && "caret-wrap")}>
          <Markdown text={m.content} />
        </div>
      )}

      {m.image && (
        <div className="mt-3 inline-block overflow-hidden rounded-3xl border border-line">
          <img src={m.image} alt="Oluşturulan görsel" className="block h-auto w-full max-w-[420px]" />
        </div>
      )}

      {m.status === "stopped" && (
        <div className="mt-2 text-xs text-muted">{m.content || m.reasoning ? "Yanıt durduruldu." : "Yanıt durduruldu, içerik üretilmedi."}</div>
      )}

      {!streaming && (
        <div className="mt-2 flex items-center gap-0.5 opacity-0 transition focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100">
          {m.content && <CopyBtn text={m.content} />}
          <ActionBtn label="Yeniden üret" onClick={() => onRegenerate(m.id)} disabled={busy}>
            <RefreshCw size={15} />
          </ActionBtn>
          {m.image && (
            <ActionBtn label="Görseli indir" onClick={() => downloadFile("sentez-gorsel.svg", m.image!)}>
              <Download size={15} />
            </ActionBtn>
          )}
          <ActionBtn label="Sil" onClick={() => onDelete(m.id)}>
            <Trash2 size={15} />
          </ActionBtn>
        </div>
      )}
    </div>
  );
}
