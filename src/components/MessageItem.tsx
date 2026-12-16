import { useEffect, useState } from "react";
import { AlertCircle, Check, ChevronLeft, ChevronRight, Copy, Download, FileText, Globe, Loader2, Pencil, RefreshCw, Square, Volume2, Wrench, X } from "lucide-react";
import type { AgentStep, Message } from "../types";
import { Markdown } from "./Markdown";
import { getError } from "../lib/errors";
import { copyText, downloadFile, formatSize } from "../lib/utils";
import { speak, stopSpeaking, ttsSupported, useSpeakingId } from "../lib/speech";
import { cn } from "../utils/cn";

type Props = {
  message: Message;
  busy: boolean;
  /** Sohbet sonlandırıldı: düzenleme, yeniden üretme ve dal geçişi kapalı */
  locked?: boolean;
  reasoningOpen: boolean;
  onEdit: (id: string, text: string) => void;
  onRegenerate: (id: string) => void;
  /** Cevap dalları: bu mesaj bir dalın başıysa gezinme bilgisi */
  branch?: { index: number; total: number; go: (target: number) => void };
  voiceLang?: string;
};

function BranchNav({ branch }: { branch: NonNullable<Props["branch"]> }) {
  const btn = "flex h-7 w-6 items-center justify-center rounded-full transition-colors hover:bg-surface hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="flex items-center text-xs text-muted" role="group" aria-label="Cevap dalları">
      <button className={btn} aria-label="Önceki dal" disabled={branch.index <= 0} onClick={() => branch.go(branch.index - 1)}>
        <ChevronLeft size={14} />
      </button>
      <span className="min-w-8 text-center tabular-nums">
        {branch.index + 1}/{branch.total}
      </span>
      <button className={btn} aria-label="Sonraki dal" disabled={branch.index >= branch.total - 1} onClick={() => branch.go(branch.index + 1)}>
        <ChevronRight size={14} />
      </button>
    </div>
  );
}

function SpeakBtn({ id, text, lang }: { id: string; text: string; lang: string }) {
  const speakingId = useSpeakingId();
  if (!ttsSupported()) return null;
  const on = speakingId === id;
  return (
    <ActionBtn label={on ? "Okumayı durdur" : "Sesli oku"} onClick={() => (on ? stopSpeaking() : speak(id, text, lang))}>
      {on ? <Square size={13} fill="currentColor" /> : <Volume2 size={15} />}
    </ActionBtn>
  );
}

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
    <div className="mb-3">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="group/r -ml-1 inline-flex items-center gap-1 rounded-lg px-1 py-0.5 text-sm text-muted transition-colors duration-150 hover:text-fg"
      >
        <span className={cn(streaming && "shimmer-text")}>{streaming ? "Düşünüyor…" : "Düşündü"}</span>
        <ChevronRight size={14} className={cn("transition-transform duration-300 ease-smooth", open && "rotate-90")} />
      </button>
      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-smooth",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="overflow-hidden">
          <div className="mt-1.5 whitespace-pre-wrap border-l-2 border-line pl-4 text-[14px] leading-7 text-muted">
            {text || "…"}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Terminal bloğunun küçük başlığı + kopyala düğmesi. */
function TermLabel({ children, copy }: { children: string; copy?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center justify-between px-3 pt-2 text-[11px] font-medium tracking-wide text-muted">
      <span>{children}</span>
      {copy && (
        <button
          type="button"
          aria-label="Kopyala"
          onClick={() => {
            void copyText(copy);
            setDone(true);
            setTimeout(() => setDone(false), 1200);
          }}
          className="rounded-md p-1 hover:bg-hover hover:text-ink"
        >
          {done ? <Check size={12} /> : <Copy size={12} />}
        </button>
      )}
    </div>
  );
}

/** Ajan adımı: tıklayınca terminal gibi İstek (komut) ve Yanıt (çıktı) açılır. Adımın kendi düşünme süreci ve anonsu üstünde gösterilir. */
function StepHead({ s, reasoningOpen }: { s: AgentStep; reasoningOpen: boolean }) {
  const [open, setOpen] = useState(false);
  const has = !!(s.input || s.output);
  const isShell = s.tool === "bash" || s.tool === "files";
  // "çıkış kodu: N" satırını ayır, rozet olarak göster
  const m = s.output?.match(/^çıkış kodu: (-?\d+)([^\n]*)\n?([\s\S]*)$/);
  const exit = m ? Number(m[1]) : null;
  const body = m ? m[3] : s.output ?? "";
  const failed = s.status === "err" || (exit !== null && exit !== 0);
  return (
    <>
      {s.reasoning && <Reasoning text={s.reasoning} streaming={false} defaultOpen={reasoningOpen} />}
      {s.note && <p className="mb-1 text-[15px] leading-6">{s.note}</p>}
      <button
        type="button"
        disabled={!has}
        onClick={() => setOpen((o) => !o)}
        className={cn("flex w-full items-center gap-2 text-left text-[13px] text-muted", has && "hover:text-ink")}
        aria-expanded={open}
      >
        {s.status === "run" ? <Loader2 size={13} className="shrink-0 animate-spin" /> : s.status === "ok" ? <Check size={13} className="shrink-0" /> : <X size={13} className="shrink-0 text-red-500" />}
        <Wrench size={12} className="shrink-0 opacity-60" />
        <span className={cn("truncate", s.status === "run" && "shimmer-text")}>{s.label}</span>
        {has && <ChevronRight size={13} className={cn("shrink-0 transition-transform duration-300 ease-smooth", open && "rotate-90")} />}
      </button>
      <div className={cn("grid transition-[grid-template-rows,opacity] duration-300 ease-smooth", open && has ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
        <div className="overflow-hidden">
          <div className="my-1.5 ml-6 overflow-hidden rounded-xl border border-line bg-surface font-mono text-[12px] leading-[1.6] text-fg">
            {s.input && (
              <div>
                <TermLabel copy={s.input}>İstek</TermLabel>
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words px-3 pb-2.5 pt-1">
                  {isShell && <span className="select-none text-muted">$ </span>}
                  {s.input}
                </pre>
              </div>
            )}
            <div className={cn(s.input && "border-t border-line")}>
              <TermLabel copy={body || undefined}>Yanıt</TermLabel>
              <pre className={cn("max-h-64 overflow-auto whitespace-pre-wrap break-words px-3 pb-2.5 pt-1", failed && "text-red-500")}>
                {s.status === "run" ? <span className="shimmer-text">çalışıyor…</span> : body || (exit !== null ? "(çıktı yok)" : "")}
              </pre>
              {exit !== null && (
                <div className="flex items-center gap-1.5 border-t border-line px-3 py-1.5 text-[11px] text-muted">
                  <span className={cn("inline-block h-1.5 w-1.5 rounded-full", exit === 0 ? "bg-ink" : "bg-red-500")} />
                  çıkış kodu {exit}
                  {m?.[2]?.trim() ? ` ${m[2].trim()}` : ""}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export function MessageItem({ message: m, busy, locked = false, reasoningOpen, onEdit, onRegenerate, branch, voiceLang = "tr-TR" }: Props) {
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
          <div className={cn("flex items-center transition focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100", branch ? "opacity-100" : "opacity-0")}>
            {branch && !locked && <BranchNav branch={branch} />}
            <CopyBtn text={m.content} />
            {!locked && (
            <ActionBtn
              label="Düzenle"
              onClick={() => {
                setDraft(m.content);
                setEditing(true);
              }}
            >
              <Pencil size={15} />
            </ActionBtn>
            )}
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
      {m.steps && m.steps.length > 0 && (
        <div className="mb-2 space-y-1">
          {m.steps.map((s, i) => (
            <div key={i}>
              <StepHead s={s} reasoningOpen={reasoningOpen} />
              {s.plan && s.plan.length > 0 && (
                <div className="my-1 ml-6 space-y-0.5 rounded-xl border border-line px-3 py-2 text-[13px]">
                  <div className="mb-1 h-1 overflow-hidden rounded-full bg-surface">
                    <div className="h-full rounded-full bg-ink transition-all" style={{ width: `${(s.plan.filter((p) => p.done).length / s.plan.length) * 100}%` }} />
                  </div>
                  {s.plan.map((p, j) => (
                    <div key={j} className={cn("flex items-start gap-2", p.done ? "text-muted line-through" : "")}>
                      <span className="mt-[3px] inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border border-line">{p.done && <Check size={10} />}</span>
                      <span>{p.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Son turun düşünme süreci: adımlardan sonra, cevaptan hemen önce gösterilir */}
      {m.reasoning !== undefined && (m.reasoning || streaming) && (
        <Reasoning text={m.reasoning} streaming={reasoningStreaming} defaultOpen={reasoningOpen || reasoningStreaming} />
      )}

      {m.searching && (
        <div className="mb-2 flex items-center gap-2 text-sm text-muted">
          <Globe size={14} />
          <span className="shimmer-text">Web'de aranıyor…</span>
        </div>
      )}

      {waiting && !m.searching && (
        <div className="flex h-8 items-center gap-1.5" aria-label="Yanıt hazırlanıyor">
          <span className="dot" />
          <span className="dot" style={{ animationDelay: "0.15s" }} />
          <span className="dot" style={{ animationDelay: "0.3s" }} />
        </div>
      )}

      {m.content && (
        <div className={cn(streaming && "caret-wrap")}>
          <Markdown text={m.content} messageId={m.id} />
        </div>
      )}

      {m.endsChat && (
        <div className="mt-5 flex items-center gap-3 text-[12px] text-muted" title={m.endsChat.reason}>
          <span className="h-px flex-1 bg-line" />
          <span>Bu sohbet sonlandırıldı</span>
          <span className="h-px flex-1 bg-line" />
        </div>
      )}

      {m.image && (
        <div className="mt-3 inline-block overflow-hidden rounded-3xl border border-line">
          <img src={m.image} alt="Oluşturulan görsel" className="block h-auto w-full max-w-[420px]" />
        </div>
      )}

      {m.files && m.files.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {m.files.map((f) => (
            <a key={f.url} href={f.url} download={f.name} className="inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-sm transition-colors hover:bg-surface">
              <Download size={14} /> {f.name}
            </a>
          ))}
        </div>
      )}

      {m.sources && m.sources.length > 0 && (
        <div className="mt-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs text-muted">
            <Globe size={12} />
            Kaynaklar
          </div>
          <div className="flex flex-wrap gap-1.5">
            {m.sources.map((src, i) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                title={src.snippet}
                className="flex max-w-[16rem] items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs transition-colors hover:bg-surface"
              >
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-hover text-[10px] tabular-nums">{i + 1}</span>
                <span className="truncate">{src.title}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {m.status === "error" && (
        <div role="alert" className="flex items-start gap-3 py-1">
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-500" />
          <div className="min-w-0">
            <p className="text-[15px] font-medium leading-6">{getError(m.error).title}</p>
            <p className="text-sm leading-6 text-muted">{getError(m.error).text}</p>
            {getError(m.error).retry && !locked && (
              <button
                onClick={() => onRegenerate(m.id)}
                disabled={busy}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-sm transition-colors duration-150 hover:bg-surface disabled:opacity-40"
              >
                <RefreshCw size={14} />
                Tekrar dene
              </button>
            )}
          </div>
        </div>
      )}

      {m.status === "stopped" && (
        <div className="mt-2 text-xs text-muted">{m.content || m.reasoning ? "Yanıt durduruldu." : "Yanıt durduruldu, içerik üretilmedi."}</div>
      )}

      {!streaming && m.status !== "error" && (
        <div className={cn("mt-2 flex items-center gap-0.5 transition focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100", branch ? "opacity-100" : "opacity-0")}>
          {branch && !locked && <BranchNav branch={branch} />}
          {m.content && <CopyBtn text={m.content} />}
          {m.content && <SpeakBtn id={m.id} text={m.content} lang={voiceLang} />}
          {!locked && (
            <ActionBtn label="Yeniden üret" onClick={() => onRegenerate(m.id)} disabled={busy}>
              <RefreshCw size={15} />
            </ActionBtn>
          )}
          {m.image && (
            <ActionBtn label="Görseli indir" onClick={() => downloadFile("sentez-gorsel.svg", m.image!)}>
              <Download size={15} />
            </ActionBtn>
          )}
        </div>
      )}
    </div>
  );
}
