import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Code2, Copy, Download, ExternalLink, Eye, FolderArchive, FolderOpen, Loader2, Monitor, Play, RefreshCw, Smartphone, Tablet, Terminal, X } from "lucide-react";
import { buildPreviewDoc, canPreview, downloadText, downloadZip, runLangOf, runnableFiles, type CodeFile } from "../lib/codeBlocks";
import { canEmbedRunner } from "../lib/sandboxBridge";
import { copyText } from "../lib/utils";
import { FilesPanel } from "./FilesPanel";
import { HighlightedCode } from "./Markdown";
import { cn } from "../utils/cn";

type Props = {
  files: CodeFile[];
  fileIndex: number;
  onFile: (i: number) => void;
  streaming: boolean;
  onClose: () => void;
};

type Device = "desktop" | "tablet" | "mobile";
const DEVICES: { id: Device; icon: typeof Monitor; label: string; width: string }[] = [
  { id: "desktop", icon: Monitor, label: "Masaüstü", width: "100%" },
  { id: "tablet", icon: Tablet, label: "Tablet", width: "768px" },
  { id: "mobile", icon: Smartphone, label: "Telefon", width: "390px" },
];

const iconBtn =
  "flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-fg disabled:opacity-40 disabled:hover:bg-transparent";

/** Sağdaki "kod / önizleme" paneli. Yanıt yazılırken canlı güncellenir. */
export function CodePanel({ files, fileIndex, onFile, streaming, onClose }: Props) {
  const previewable = canPreview(files);
  const startFile = files[Math.min(fileIndex, files.length - 1)];
  const startOnPreview = !!startFile && (startFile.lang === "html" || startFile.lang === "svg" || /^\s*(<!doctype html|<html[\s>])/i.test(startFile.code));
  const [tab, setTab] = useState<"preview" | "code" | "run" | "files">(streaming || !previewable || !startOnPreview ? "code" : "preview");
  const [device, setDevice] = useState<Device>("desktop");
  const [wrap, setWrap] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reload, setReload] = useState(0);
  const prevStreaming = useRef(streaming);

  // ---- Çalıştır sekmesi (Wasmer sandbox'ı, panel içinde iframe: /runner.html) ----
  const runnable = useMemo(() => runnableFiles(files), [files]);
  const [entryPath, setEntryPath] = useState<string | null>(null);
  const [runError, setRunError] = useState("");
  /** Aktif çalıştırma işi; iframe ana sayfada gömülü kalır (sekme değişse bile süreç durmaz). */
  const [runJob, setRunJob] = useState<{ id: string; path: string } | null>(null);

  const startRun = (path: string) => {
    const target = files.find((f) => f.path === path);
    const lang = target && runLangOf(target);
    if (!target || !lang) return;
    const id = Math.random().toString(36).slice(2, 10);
    try {
      localStorage.setItem(`sentez:run:${id}`, JSON.stringify({ entry: target.path, lang, files: files.map((f) => ({ path: f.path, code: f.code })) }));
    } catch {
      setRunError("Dosyalar tarayıcı deposuna sığmadı.");
      return;
    }
    setRunError("");
    if (canEmbedRunner()) {
      // Sayfa yalıtımlı (Chrome/Edge/Firefox): çalıştırıcı panelin içinde açılır.
      setRunJob({ id, path: target.path });
      setTab("run");
    } else {
      // Yalıtım yok (eski Safari vb.): eski yol, yeni sekme.
      window.open(`/runner.html?id=${id}`, "_blank");
    }
  };

  // Yazma bitince önizlemeye geç, yeniden yazılırsa koda dön (Dosyalar sekmesinde kullanıcıyı gezdirme)
  useEffect(() => {
    if (tab !== "files") {
      if (prevStreaming.current && !streaming && previewable) setTab("preview");
      if (!prevStreaming.current && streaming) setTab("code");
    }
    prevStreaming.current = streaming;
  }, [streaming, previewable, tab]);

  useEffect(() => {
    if (!previewable && tab === "preview") setTab("code");
  }, [previewable, tab]);

  const file = files[Math.min(fileIndex, files.length - 1)];
  const liveDoc = useMemo(() => buildPreviewDoc(files), [files]);
  const [doc, setDoc] = useState(liveDoc);
  useEffect(() => {
    if (!streaming) {
      setDoc(liveDoc);
      return;
    }
    const t = setTimeout(() => setDoc(liveDoc), 600);
    return () => clearTimeout(t);
  }, [liveDoc, streaming]);

  // Kod sekmesinde akış sırasında en alta kaydır
  const codeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (streaming && tab === "code") codeRef.current?.scrollTo({ top: codeRef.current.scrollHeight });
  }, [file?.code, streaming, tab]);

  // Dosya yok (kodsuz sohbet): panel "Dosyalar" modunda açılır — sandbox tarayıcı her sohbette kullanılabilir.
  if (!files.length) {
    return (
      <div className="flex h-full min-h-0 w-full flex-col bg-bg">
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3">
          <div className="flex rounded-xl bg-surface p-0.5 ring-1 ring-line">
            <span className="flex items-center gap-1.5 rounded-[10px] bg-bg px-3 py-1.5 text-sm font-medium shadow-sm">
              <FolderOpen size={14} />
              Dosyalar
            </span>
          </div>
          <div className="ml-auto flex items-center gap-0.5">
            <button onClick={onClose} title="Paneli kapat" aria-label="Paneli kapat" className={iconBtn}>
              <X size={17} />
            </button>
          </div>
        </div>
        <FilesPanel />
      </div>
    );
  }
  if (!file) return null;
  const width = DEVICES.find((d) => d.id === device)!.width;

  const openNewTab = () => {
    if (!doc) return;
    const url = URL.createObjectURL(new Blob([doc], { type: "text/html;charset=utf-8" }));
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const download = () => {
    if (tab === "preview" && doc) downloadText("site.html", doc, "text/html;charset=utf-8");
    else downloadText(file.name, file.code);
  };

  const lines = file.code ? file.code.split("\n").length : 0;
  const fileRunnable = !!runLangOf(file);
  const entry = runnable.find((r) => r.file.path === entryPath) ?? runnable.find((r) => r.file.path === file.path) ?? runnable[0];
  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-bg">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3">
        <div className="flex rounded-xl bg-surface p-0.5 ring-1 ring-line">
          <button
            disabled={!previewable}
            onClick={() => setTab("preview")}
            className={cn(
              "flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-sm transition-colors disabled:opacity-40",
              tab === "preview" ? "bg-bg font-medium shadow-sm" : "text-muted hover:text-fg",
            )}
          >
            <Eye size={14} />
            Önizleme
          </button>
          <button
            onClick={() => setTab("code")}
            className={cn(
              "flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-sm transition-colors",
              tab === "code" ? "bg-bg font-medium shadow-sm" : "text-muted hover:text-fg",
            )}
          >
            <Code2 size={14} />
            Kod
          </button>
          {runnable.length > 0 && !streaming && (
            <button
              onClick={() => setTab("run")}
              className={cn(
                "flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-sm transition-colors",
                tab === "run" ? "bg-bg font-medium shadow-sm" : "text-muted hover:text-fg",
              )}
            >
              <Terminal size={14} />
              Çalıştır
            </button>
          )}
          <button
            onClick={() => setTab("files")}
            className={cn(
              "flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-sm transition-colors",
              tab === "files" ? "bg-bg font-medium shadow-sm" : "text-muted hover:text-fg",
            )}
          >
            <FolderOpen size={14} />
            Dosyalar
          </button>
        </div>
        {streaming && (
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <Loader2 size={13} className="animate-spin" />
            <span className="max-sm:hidden">Yazılıyor…</span>
          </span>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          {tab === "preview" ? (
            <>
              <div className="mr-1 flex items-center max-md:hidden">
                {DEVICES.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setDevice(d.id)}
                    title={d.label}
                    aria-label={d.label}
                    aria-pressed={device === d.id}
                    className={cn(iconBtn, device === d.id && "bg-hover text-fg")}
                  >
                    <d.icon size={15} />
                  </button>
                ))}
              </div>
              <button onClick={() => setReload((n) => n + 1)} title="Yenile" aria-label="Yenile" className={iconBtn}>
                <RefreshCw size={15} />
              </button>
              <button onClick={openNewTab} title="Yeni sekmede aç" aria-label="Yeni sekmede aç" className={iconBtn}>
                <ExternalLink size={15} />
              </button>
            </>
          ) : tab !== "files" ? (
            <button
              onClick={async () => {
                if (await copyText(file.code)) {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }
              }}
              title="Kodu kopyala"
              aria-label="Kodu kopyala"
              className={iconBtn}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
            </button>
          ) : null}
          {files.length > 1 && (
            <button onClick={() => void downloadZip(files)} title="Tüm dosyaları ZIP indir" aria-label="ZIP indir" className={iconBtn}>
              <FolderArchive size={15} />
            </button>
          )}
          {fileRunnable && tab !== "files" && (
            <button
              onClick={() => startRun(file.path)}
              disabled={streaming}
              title="Wasmer sandbox'ında çalıştır"
              aria-label="Çalıştır"
              className="mr-1 flex h-8 items-center gap-1.5 rounded-lg bg-fg px-2.5 text-sm font-medium text-bg transition-colors hover:opacity-90 disabled:opacity-40"
            >
              <Play size={13} />
              <span className="max-sm:hidden">Çalıştır</span>
            </button>
          )}
          {tab !== "files" && (
            <button onClick={download} title="İndir" aria-label="İndir" className={iconBtn}>
              <Download size={15} />
            </button>
          )}
          <button onClick={onClose} title="Paneli kapat" aria-label="Paneli kapat" className={iconBtn}>
            <X size={17} />
          </button>
        </div>
      </div>

      {(tab === "code" || (files.length > 1 && tab !== "run" && tab !== "files")) && (
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line px-3 py-2 [&::-webkit-scrollbar]:hidden">
          {files.map((f, i) => (
            <button
              key={`${f.name}-${i}`}
              onClick={() => {
                onFile(i);
                setTab("code");
              }}
              className={cn(
                "shrink-0 rounded-lg px-2.5 py-1 text-xs transition-colors",
                i === fileIndex && tab === "code" ? "bg-surface font-medium ring-1 ring-line" : "text-muted hover:bg-hover hover:text-fg",
              )}
            >
              {f.path}
            </button>
          ))}
          {tab === "code" && (
            <button
              onClick={() => setWrap((w) => !w)}
              className={cn("ml-auto shrink-0 rounded-lg px-2.5 py-1 text-xs transition-colors hover:bg-hover", wrap ? "text-fg" : "text-muted")}
            >
              Satır kaydır
            </button>
          )}
        </div>
      )}

      {tab === "files" ? (
        <FilesPanel />
      ) : tab === "run" ? (
        <div className={cn("flex flex-col gap-2 bg-side p-3", runJob ? "shrink-0" : "min-h-0 flex-1")}>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {runnable.map(({ file: f, lang }) => (
              <button
                key={f.path}
                onClick={() => setEntryPath(f.path)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs transition-colors",
                  entry?.file.path === f.path ? "bg-surface font-medium ring-1 ring-line" : "text-muted hover:bg-hover hover:text-fg",
                )}
              >
                {f.path} <span className="text-muted">· {lang}</span>
              </button>
            ))}
            <div className="ml-auto flex items-center gap-1">
              <button
                onClick={() => entry && startRun(entry.file.path)}
                disabled={!entry}
                className="flex items-center gap-1.5 rounded-lg bg-ink px-2.5 py-1 text-xs font-medium text-ink-fg transition-opacity hover:opacity-85 disabled:opacity-50"
              >
                <Play size={12} />
                {entry ? `${entry.file.path} dosyasını çalıştır` : "Çalıştır"}
              </button>
              {runJob && (
                <button
                  onClick={() => window.open(`/runner.html?id=${runJob.id}`, "_blank", "noopener")}
                  title="Yeni sekmede aç"
                  aria-label="Yeni sekmede aç"
                  className={iconBtn}
                >
                  <ExternalLink size={14} />
                </button>
              )}
            </div>
          </div>
          {runError && <div className="shrink-0 text-xs text-red-500">{runError}</div>}
          {!runJob && (
            <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-muted">
              Kod, tarayıcıda <b className="text-fg">Wasmer</b> sandbox'ında (WebAssembly / WASIX) çalışır; çıktı ve girdi (stdin) burada, panel içinde açılır.
            </div>
          )}
        </div>
      ) : tab === "preview" ? (
        <div className="min-h-0 flex-1 overflow-auto bg-surface p-0 md:p-3">
          {doc ? (
            <div className="mx-auto h-full transition-[max-width] duration-300" style={{ maxWidth: width }}>
              <iframe
                key={reload}
                title="Site önizlemesi"
                sandbox="allow-scripts allow-forms allow-modals allow-popups"
                srcDoc={doc}
                className="h-full w-full bg-white md:rounded-xl md:shadow-sm md:ring-1 md:ring-line"
              />
            </div>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted">Önizleme yok</div>
          )}
        </div>
      ) : (
        <div ref={codeRef} className="min-h-0 flex-1 overflow-auto bg-side">
          <HighlightedCode code={file.code} lang={file.lang} wrap={wrap} />
        </div>
      )}

      {/* Çalıştırıcı: iş başladığında canlı kalır; Kod/Önizleme sekmesine geçilse bile süreç durmaz. */}
      {runJob && (
        <iframe
          key={runJob.id}
          src={`/runner.html?id=${runJob.id}`}
          title="Sentez · Wasmer çalıştırıcı"
          className={cn("min-h-0 w-full flex-1 border-0 bg-[#0d0d0d]", tab !== "run" && "hidden")}
        />
      )}

      {tab === "code" && (
        <div className="flex shrink-0 items-center justify-between border-t border-line px-4 py-1.5 text-[11px] text-muted">
          <span>{file.lang || "metin"}</span>
          <span>{lines} satır</span>
        </div>
      )}
    </div>
  );
}
