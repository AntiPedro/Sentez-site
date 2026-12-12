import { useEffect, useRef, useState } from "react";
import { ArrowUp, FileText, Plus, Square, X } from "lucide-react";
import type { ApiModel, Attachment } from "../types";
import { formatSize, uid } from "../lib/utils";
import { ModelPicker } from "./ModelPicker";
import { cn } from "../utils/cn";

type Props = {
  onSend: (text: string, attachments: Attachment[]) => void;
  onStop: () => void;
  streaming: boolean;
  isImage: boolean;
  models: ApiModel[];
  selected: string;
  onSelect: (id: string) => void;
  status: "loading" | "ok" | "error";
  onRefresh: () => void;
};

const MAX_FILES = 5;

function readFile(file: File): Promise<Attachment> {
  return new Promise((resolve) => {
    const base: Attachment = { id: uid(), name: file.name, mime: file.type, size: file.size };
    if (file.type.startsWith("image/") && file.size < 1_500_000) {
      const fr = new FileReader();
      fr.onload = () => resolve({ ...base, dataUrl: String(fr.result) });
      fr.onerror = () => resolve(base);
      fr.readAsDataURL(file);
    } else {
      resolve(base);
    }
  });
}

export function Composer({ onSend, onStop, streaming, isImage, models, selected, onSelect, status, onRefresh }: Props) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [drag, setDrag] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    taRef.current?.focus();
  }, []);

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 220) + "px";
  }, [text]);

  const canSend = (text.trim().length > 0 || files.length > 0) && !streaming;

  const submit = () => {
    if (!canSend) return;
    onSend(text, files);
    setText("");
    setFiles([]);
  };

  const addFiles = async (list: FileList | File[]) => {
    const arr = Array.from(list).slice(0, MAX_FILES - files.length);
    if (!arr.length) return;
    const read = await Promise.all(arr.map(readFile));
    setFiles((f) => [...f, ...read].slice(0, MAX_FILES));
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
        "rounded-[28px] border border-line bg-surface/70 p-3 shadow-[0_8px_30px_rgba(0,0,0,0.06)] transition focus-within:border-muted/50 focus-within:bg-surface",
        drag && "border-fg bg-surface",
      )}
    >
      {files.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2 px-1 pt-1">
          {files.map((f) => (
            <div
              key={f.id}
              className="group relative flex items-center gap-2 rounded-2xl bg-bg py-1.5 pl-1.5 pr-3 ring-1 ring-line"
            >
              {f.dataUrl ? (
                <img src={f.dataUrl} alt={f.name} className="h-9 w-9 rounded-xl object-cover" />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface">
                  <FileText size={16} />
                </span>
              )}
              <span className="max-w-[140px]">
                <span className="block truncate text-xs font-medium">{f.name}</span>
                <span className="block text-[11px] text-muted">{formatSize(f.size)}</span>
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
        value={text}
        rows={1}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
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
        placeholder={isImage ? "Oluşturmak istediğin görseli anlat…" : "Bir mesaj yaz…"}
        className="block max-h-[220px] w-full resize-none bg-transparent px-3 pb-2 pt-2 text-[15px] leading-6 outline-none placeholder:text-muted"
      />

      <div className="mt-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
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
          <button
            onClick={() => fileRef.current?.click()}
            disabled={files.length >= MAX_FILES}
            aria-label="Dosya ekle"
            title="Dosya ekle"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-bg/70 ring-1 ring-line transition hover:bg-hover disabled:opacity-40"
          >
            <Plus size={17} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <ModelPicker models={models} selected={selected} onSelect={onSelect} status={status} onRefresh={onRefresh} />
          {streaming ? (
            <button
              onClick={onStop}
              aria-label="Durdur"
              title="Durdur"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-ink-fg transition hover:opacity-85"
            >
              <Square size={13} fill="currentColor" />
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={!canSend}
              aria-label="Gönder"
              title="Gönder"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-ink-fg transition hover:opacity-85 disabled:bg-hover disabled:text-muted"
            >
              <ArrowUp size={17} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
