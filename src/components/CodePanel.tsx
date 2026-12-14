import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Code2, Copy, Download, ExternalLink, Eye, FolderArchive, Loader2, Monitor, Play, RefreshCw, Smartphone, Square, Tablet, Terminal, Trash2, X } from "lucide-react";
import { buildPreviewDoc, canPreview, downloadText, downloadZip, runKind, type CodeFile } from "../lib/codeBlocks";
import { buildJsRunDoc, type ConsoleLine } from "../lib/sandboxRun";
import { copyText } from "../lib/utils";
import { runPython, stopPython, type PyEvent } from "../lib/pyRunner";
import { HighlightedCode } from "./Markdown";
import { cn } from "../utils/cn";

type Props = {
  files: CodeFile[];
  fileIndex: number;
  onFile: (i: number) => void;
  streaming: boolean;
  onClose: () => void;
};

type OutLine = { kind: "out" | "err" | "info"; text: string } | { kind: "img"; text: string };
const isPython = (lang: string) => lang === "python" || lang === "py";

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
  const [tab, setTab] = useState<"preview" | "code" | "run">(streaming || !previewable || !startOnPreview ? "code" : "preview");
  const [device, setDevice] = useState<Device>("desktop");
  const [wrap, setWrap] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reload, setReload] = useState(0);
  const prevStreaming = useRef(streaming);

  // ---- Çalıştır sekmesi (JS tarayıcıda, Node ayrı sekmede) ----
  const kind = runKind(files);
  const [runDoc, setRunDoc] = useState<string | null>(null);
  const [runId, setRunId] = useState(0);
  const [running, setRunning] = useState(false);
  const [outLines, setOutLines] = useState<ConsoleLine[]>([]);
  const runFrame = useRef<HTMLIFrameElement>(null);
  const runOutRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== runFrame.current?.contentWindow || !e.data?.sentez) return;
      if (e.data.kind === "done") setRunning(false);
      else setOutLines((l) => [...l, { kind: e.data.kind, text: String(e.data.text) }].slice(-500));
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);
  useEffect(() => runOutRef.current?.scrollTo({ top: runOutRef.current.scrollHeight }), [outLines]);

  const startRun = () => {
    if (kind === "node") {
      const id = Math.random().toString(36).slice(2, 10);
      try {
        localStorage.setItem(`sentez:run:${id}`, JSON.stringify(files.map((f) => ({ path: f.path, code: f.code }))));
      } catch {
        setOutLines([{ kind: "error", text: "Dosyalar tarayıcı deposuna sığmadı." }]);
        return;
      }
      window.open(`/runner.html?id=${id}`, "_blank");
      return;
    }
    setOutLines([]);
    setRunning(true);
    setRunDoc(buildJsRunDoc(files));
    setRunId((n) => n + 1);
  };

  // Python çalıştırma (Pyodide / WebAssembly, tarayıcıda)
  const [runState, setRunState] = useState<"idle" | "running">("idle");
  const [status, setStatus] = useState("");
  const [output, setOutput] = useState<OutLine[]>([]);
  const outRef = useRef<HTMLDivElement>(null);
  useEffect(() => () => stopPython(), []);
  useEffect(() => {
    outRef.current?.scrollTo({ top: outRef.current.scrollHeight });
  }, [output]);

  // Yazma bitince önizlemeye geç, yeniden yazılırsa koda dön
  useEffect(() => {
    if (prevStreaming.current && !streaming && previewable) setTab("preview");
    if (!prevStreaming.current && streaming) setTab("code");
    prevStreaming.current = streaming;
  }, [streaming, previewable]);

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
  const runnable = isPython(file.lang);

  const run = () => {
    if (runState === "running") {
      stopPython();
      return;
    }
    setOutput([]);
    setRunState("running");
    setStatus("Başlatılıyor…");
    const onEvent = (e: PyEvent) => {
      if (e.type === "status") setStatus(e.text);
      else if (e.type === "out") setOutput((o) => [...o, { kind: "out", text: e.text }]);
      else if (e.type === "err") setOutput((o) => [...o, { kind: "err", text: e.text }]);
      else if (e.type === "img") setOutput((o) => [...o, { kind: "img", text: e.text }]);
      else if (e.type === "error") setOutput((o) => [...o, { kind: "err", text: e.text }]);
      else if (e.type === "stopped") setOutput((o) => [...o, { kind: "info", text: "Durduruldu." }]);
    };
    runPython(file.code, onEvent).then(() => {
      setRunState("idle");
      setStatus("");
    });
  };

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
          {kind && !streaming && (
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
          ) : (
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
          )}
          {files.length > 1 && (
            <button onClick={() => void downloadZip(files)} title="Tüm dosyaları ZIP indir" aria-label="ZIP indir" className={iconBtn}>
              <FolderArchive size={15} />
            </button>
          )}
          {runnable && (
            <button
              onClick={run}
              disabled={streaming}
              title={runState === "running" ? "Durdur" : "Python'u çalıştır"}
              aria-label={runState === "running" ? "Durdur" : "Çalıştır"}
              className={cn(
                "mr-1 flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-colors disabled:opacity-40",
                runState === "running" ? "bg-hover text-fg" : "bg-fg text-bg hover:opacity-90",
              )}
            >
              {runState === "running" ? <Square size={13} /> : <Play size={13} />}
              <span className="max-sm:hidden">{runState === "running" ? "Durdur" : "Çalıştır"}</span>
            </button>
          )}
          <button onClick={download} title="İndir" aria-label="İndir" className={iconBtn}>
            <Download size={15} />
          </button>
          <button onClick={onClose} title="Paneli kapat" aria-label="Paneli kapat" className={iconBtn}>
            <X size={17} />
          </button>
        </div>
      </div>

      {(tab === "code" || (files.length > 1 && tab !== "run")) && (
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

      {tab === "run" ? (
        <div className="flex min-h-0 flex-1 flex-col bg-side">
          <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
            <button
              onClick={startRun}
              disabled={running}
              className="flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-ink-fg transition-opacity hover:opacity-85 disabled:opacity-50"
            >
              {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              {kind === "node" ? "Node'da çalıştır" : "JavaScript'i çalıştır"}
            </button>
            <span className="text-xs text-muted">
              {kind === "node"
                ? "npm install + dev sunucusu, tarayıcıda (yeni sekme)"
                : "İzole iframe'de çalışır"}
            </span>
            {outLines.length > 0 && (
              <button onClick={() => setOutLines([])} className="ml-auto rounded-lg px-2 py-1 text-xs text-muted hover:bg-hover hover:text-fg">
                Temizle
              </button>
            )}
          </div>
          <div ref={runOutRef} className="min-h-0 flex-1 overflow-auto p-3 font-mono text-[12.5px] leading-5">
            {outLines.length === 0 && !running && <div className="text-muted">Çıktı burada görünür.</div>}
            {outLines.map((l, i) => (
              <div key={i} className={cn("whitespace-pre-wrap break-words", l.kind === "error" && "text-red-500", l.kind === "info" && "text-muted", l.kind === "result" && "text-muted")}>
                {l.kind === "result" ? "→ " : ""}
                {l.text}
              </div>
            ))}
          </div>
          {runDoc && <iframe key={runId} ref={runFrame} title="Çalıştırıcı" sandbox="allow-scripts" srcDoc={runDoc} className="hidden" />}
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

      {runnable && tab === "code" && (runState === "running" || output.length > 0) && (
        <div className="flex max-h-[45%] min-h-[96px] shrink-0 flex-col border-t border-line bg-surface">
          <div className="flex items-center justify-between px-4 py-1.5 text-[11px] text-muted">
            <span className="flex items-center gap-1.5 font-medium">
              {runState === "running" && <Loader2 size={12} className="animate-spin" />}
              {runState === "running" ? status : "Çıktı"}
            </span>
            {runState === "idle" && (
              <button onClick={() => setOutput([])} className="flex items-center gap-1 hover:text-fg" title="Çıktıyı temizle">
                <Trash2 size={12} />
                Temizle
              </button>
            )}
          </div>
          <div ref={outRef} className="min-h-0 flex-1 overflow-auto px-4 pb-3 font-mono text-[12.5px] leading-relaxed">
            {output.map((l, i) =>
              l.kind === "img" ? (
                <img key={i} src={l.text} alt="Grafik çıktısı" className="my-2 max-w-full rounded-lg bg-white ring-1 ring-line" />
              ) : (
                <div key={i} className={cn("whitespace-pre-wrap break-words", l.kind === "err" && "text-red-500", l.kind === "info" && "text-muted")}>
                  {l.text}
                </div>
              ),
            )}
            {runState === "idle" && output.length === 0 && <span className="text-muted">Çıktı yok.</span>}
          </div>
        </div>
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
