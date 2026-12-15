import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowUp, Bot, FileText, Globe, ImagePlus, Loader2, Mic, Paperclip, Plus, Sparkles, Square, X, Image as ImageIcon } from "lucide-react";
import type { ApiModel, Attachment, Effort } from "../types";
import { formatSize, uid } from "../lib/utils";
import { extractText, isDocument } from "../lib/documents";
import { useDictation } from "../lib/speech";
import { ERRORS, type ErrorCode } from "../lib/errors";
import { ModelPicker } from "./ModelPicker";
import { Popover } from "./Popover";
import { cn } from "../utils/cn";

type Props = {
  onSend: (text: string, attachments: Attachment[]) => void;
  onStop: () => void;
  streaming: boolean;
  isImage: boolean;
  models: ApiModel[];
  selected: string;
  onSelect: (id: string) => void;
  effort: Effort;
  onEffort: (e: Effort) => void;
  canGenerateImage: boolean;
  onImageMode: (on: boolean) => void;
  enterToSend?: boolean;
  webSearch: boolean;
  onWebSearch: (on: boolean) => void;
  agent: boolean;
  onAgent: (on: boolean) => void;
  voiceLang: string;
};

const MAX_FILES = 5;
const MAX_SIZE = 10 * 1024 * 1024;

function readFile(file: File): Promise<Attachment> {
  return new Promise((resolve) => {
    const base: Attachment = { id: uid(), name: file.name, mime: file.type, size: file.size };
    if (file.type.startsWith("image/") && file.size < 1_500_000) {
      const fr = new FileReader();
      fr.onload = () => resolve({ ...base, dataUrl: String(fr.result) });
      fr.onerror = () => resolve(base);
      fr.readAsDataURL(file);
    } else if (/\.zip$/i.test(file.name) && file.size < 8 * 1024 * 1024) {
      // Ajan zip'i açıp içine bakabilsin diye içeriği sakla
      const fr = new FileReader();
      fr.onload = () => resolve({ ...base, dataUrl: String(fr.result) });
      fr.onerror = () => resolve(base);
      fr.readAsDataURL(file);
    } else if (isDocument(file)) {
      // Belgeden soru sorma: metni çıkar
      extractText(file).then((t) => resolve(t ? { ...base, ...t } : base));
    } else {
      resolve(base);
    }
  });
}

function MenuItem({
  icon,
  label,
  onClick,
  disabled,
  active,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-[background-color,transform] duration-150 hover:bg-hover active:scale-[0.98] disabled:opacity-40 disabled:hover:bg-transparent",
        active && "bg-surface font-medium",
      )}
    >
      <span className="text-muted">{icon}</span>
      <span className="flex-1">{label}</span>
      {active && <span className="h-1.5 w-1.5 rounded-full bg-ink" />}
    </button>
  );
}

export function Composer({
  onSend,
  onStop,
  streaming,
  isImage,
  models,
  selected,
  onSelect,
  effort,
  onEffort,
  canGenerateImage,
  onImageMode,
  enterToSend = true,
  webSearch,
  onWebSearch,
  agent,
  onAgent,
  voiceLang,
}: Props) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [drag, setDrag] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState<ErrorCode | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  const [reading, setReading] = useState(0);
  const dictation = useDictation(voiceLang, (t) =>
    setText((cur) => (cur && !/\s$/.test(cur) ? cur + " " : cur) + t.trim()),
  );

  const showNotice = (code: ErrorCode) => {
    setNotice(code);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4500);
  };
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  useEffect(() => {
    taRef.current?.focus();
  }, []);

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 220) + "px";
  }, [text]);

  const canSend = (text.trim().length > 0 || files.length > 0) && !streaming && reading === 0;

  const submit = () => {
    if (!canSend) return;
    if (dictation.listening) dictation.stop();
    onSend(text, files);
    setText("");
    setFiles([]);
  };

  const addFiles = async (list: FileList | File[]) => {
    const incoming = Array.from(list);
    const room = MAX_FILES - files.length;
    const fits = incoming.filter((f) => f.size <= MAX_SIZE);
    if (fits.length < incoming.length) showNotice("file_too_large");
    else if (incoming.length > room) showNotice("file_too_many");
    const arr = fits.slice(0, Math.max(0, room));
    if (!arr.length) return;
    setReading((n) => n + 1);
    try {
      const read = await Promise.all(arr.map(readFile));
      setFiles((f) => [...f, ...read].slice(0, MAX_FILES));
    } finally {
      setReading((n) => n - 1);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
      }}
      className={cn(
        "relative rounded-3xl border border-line bg-panel p-2",
        drag && "border-dashed",
      )}
    >
      {drag && (
        <div className="drop-hint pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-3xl bg-panel/85 text-sm font-medium text-muted backdrop-blur-[2px]">
          Dosyaları buraya bırak
        </div>
      )}
      {notice && (
        <div
          role="alert"
          className="animate-fade-in mb-2 flex items-start gap-2 px-2 pt-1 text-[13px] leading-5 text-red-500"
        >
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <span>
            <span className="font-medium">{ERRORS[notice].title}.</span>{" "}
            <span className="text-muted">{ERRORS[notice].text}</span>
          </span>
          <button onClick={() => setNotice(null)} aria-label="Kapat" className="ml-auto shrink-0 text-muted hover:text-fg">
            <X size={14} />
          </button>
        </div>
      )}

      {reading > 0 && (
        <div className="mb-2 flex items-center gap-2 px-3 pt-1 text-xs text-muted">
          <Loader2 size={13} className="animate-spin" />
          Belge okunuyor…
        </div>
      )}

      {dictation.error && dictation.error !== "unsupported" && (
        <div className="mb-2 px-3 pt-1 text-xs text-red-500">
          {dictation.error === "not-allowed" || dictation.error === "service-not-allowed"
            ? "Mikrofon izni verilmedi. Tarayıcı ayarlarından izin ver."
            : "Sesli giriş çalışmadı. Tekrar dene."}
        </div>
      )}

      {files.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2 px-1 pt-1">
          {files.map((f) => (
            <div
              key={f.id}
              className="group relative flex items-center gap-2 rounded-2xl bg-bg py-1.5 pl-1.5 pr-3 ring-1 ring-line"
            >
              {f.dataUrl && f.mime.startsWith("image/") ? (
                <img src={f.dataUrl} alt={f.name} className="h-9 w-9 rounded-xl object-cover" />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface">
                  <FileText size={16} />
                </span>
              )}
              <span className="max-w-[140px]">
                <span className="block truncate text-xs font-medium">{f.name}</span>
                <span className="block text-[11px] text-muted">
                  {formatSize(f.size)}
                  {f.text ? ` · okundu${f.truncated ? " (kısmen)" : ""}` : ""}
                </span>
              </span>
              <button
                aria-label="Eki kaldır"
                onClick={() => setFiles((arr) => arr.filter((x) => x.id !== f.id))}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-ink-fg opacity-0 transition group-hover:opacity-100 max-md:opacity-100"
              >
                <X size={11} />
              </button>
            </div>
          ))}
        </div>
      )}

      <textarea
        ref={taRef}
        value={dictation.listening && dictation.interim ? text + (text && !/\s$/.test(text) ? " " : "") + dictation.interim : text}
        rows={1}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.key !== "Enter") return;
          const send = enterToSend ? !e.shiftKey : e.ctrlKey || e.metaKey;
          if (send) {
            e.preventDefault();
            submit();
          }
        }}
        onPaste={(e) => {
          const imgs = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
          if (imgs.length) {
            e.preventDefault();
            addFiles(imgs);
          }
        }}
        placeholder={dictation.listening ? "Dinliyorum… konuş" : isImage ? "Oluşturmak istediğin görseli anlat…" : "Bir mesaj yaz…"}
        className="block max-h-[220px] w-full resize-none bg-transparent px-3 pb-1.5 pt-2.5 text-[15px] leading-6 outline-none placeholder:text-muted/80"
      />

      <div className="mt-1 flex items-center justify-between gap-2 border-t border-line/60 px-1 pt-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={photoRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <Popover
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            className="w-60"
            stagger
            trigger={
              <button
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Ekle"
                aria-expanded={menuOpen}
                title="Ekle"
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-full text-muted transition-[background-color,color] duration-150 hover:bg-hover hover:text-fg",
                  menuOpen && "bg-hover text-fg",
                )}
              >
                <Plus size={19} strokeWidth={2} />
              </button>
            }
          >
            <MenuItem
              icon={<Paperclip size={16} />}
              label="Dosya yükle"
              disabled={files.length >= MAX_FILES}
              onClick={() => {
                setMenuOpen(false);
                fileRef.current?.click();
              }}
            />
            <MenuItem
              icon={<ImageIcon size={16} />}
              label="Fotoğraf yükle"
              disabled={files.length >= MAX_FILES}
              onClick={() => {
                setMenuOpen(false);
                photoRef.current?.click();
              }}
            />
            {!isImage && (
              <MenuItem
                icon={<Globe size={16} />}
                label="Web'de ara"
                active={webSearch}
                onClick={() => {
                  setMenuOpen(false);
                  onWebSearch(!webSearch);
                  taRef.current?.focus();
                }}
              />
            )}
            {!isImage && (
              <MenuItem
                icon={<Bot size={16} />}
                label="Ajan modu"
                active={agent}
                onClick={() => {
                  setMenuOpen(false);
                  onAgent(!agent);
                  taRef.current?.focus();
                }}
              />
            )}
            {canGenerateImage && (
              <MenuItem
                icon={<Sparkles size={16} />}
                label="Görsel oluştur"
                active={isImage}
                onClick={() => {
                  setMenuOpen(false);
                  onImageMode(!isImage);
                  taRef.current?.focus();
                }}
              />
            )}
          </Popover>

          {webSearch && !isImage && (
            <button
              onClick={() => onWebSearch(false)}
              title="Web aramasını kapat"
              className="animate-pop inline-flex h-9 items-center gap-1.5 rounded-full bg-ink pl-3 pr-2.5 text-[13px] font-medium text-ink-fg transition-opacity hover:opacity-85"
            >
              <Globe size={15} />
              <span className="max-sm:hidden">Web</span>
              <X size={13} className="opacity-70" />
            </button>
          )}

          {agent && !isImage && (
            <button
              onClick={() => onAgent(false)}
              title="Ajan modunu kapat"
              className="animate-pop inline-flex h-9 items-center gap-1.5 rounded-full bg-ink pl-3 pr-2.5 text-[13px] font-medium text-ink-fg transition-opacity hover:opacity-85"
            >
              <Bot size={15} />
              <span className="max-sm:hidden">Ajan</span>
              <X size={13} className="opacity-70" />
            </button>
          )}

          {isImage && (
            <button
              onClick={() => onImageMode(false)}
              title="Görsel modunu kapat"
              className="animate-pop inline-flex h-9 items-center gap-1.5 rounded-full bg-ink pl-3 pr-2.5 text-[13px] font-medium text-ink-fg transition-opacity hover:opacity-85"
            >
              <ImagePlus size={15} />
              <span className="max-sm:hidden">Görsel oluştur</span>
              <X size={13} className="opacity-70" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {dictation.supported && (
            <button
              onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
              aria-label={dictation.listening ? "Dinlemeyi durdur" : "Sesli giriş"}
              aria-pressed={dictation.listening}
              title={dictation.listening ? "Dinlemeyi durdur" : "Sesli giriş"}
              className={cn(
                "relative flex h-9 w-9 items-center justify-center rounded-full transition-[background-color,color,transform] duration-150 active:scale-90",
                dictation.listening ? "bg-red-500 text-white" : "text-muted hover:bg-hover hover:text-fg",
              )}
            >
              {dictation.listening && <span className="absolute inset-0 animate-ping rounded-full bg-red-500/40" />}
              <Mic size={16} className="relative" />
            </button>
          )}
          <ModelPicker models={models} selected={selected} onSelect={onSelect} effort={effort} onEffort={onEffort} />
          {streaming ? (
            <button
              onClick={onStop}
              aria-label="Durdur"
              title="Durdur"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-ink-fg transition duration-150 hover:opacity-90 active:scale-90"
            >
              <Square key="stop" size={13} fill="currentColor" className="animate-icon-swap" />
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={!canSend}
              aria-label="Gönder"
              title="Gönder"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-ink-fg transition-[background-color,color,opacity,transform] duration-200 hover:opacity-90 active:scale-90 disabled:bg-hover disabled:text-muted disabled:active:scale-100"
            >
              <ArrowUp
                key="send"
                size={18}
                className={cn("animate-icon-swap transition-transform duration-200", canSend && "hover:-translate-y-px")}
              />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
