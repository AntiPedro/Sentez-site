import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Braces,
  ChevronDown,
  ChevronRight,
  Download,
  File,
  FileCode,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  Image,
  Landmark,
  Loader2,
  Palette,
  RefreshCw,
  Save,
} from "lucide-react";
import { bridgeCall } from "../lib/sandboxBridge";
import { formatSize } from "../lib/utils";
import { cn } from "../utils/cn";

type Entry = { path: string; kind: string; size: number };
type TreeNode = { name: string; path: string; kind: "dir" | "file"; size: number; children: TreeNode[] };

const smallBtn =
  "inline-flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1.5 text-xs ring-1 ring-line transition-colors hover:bg-hover disabled:opacity-40 disabled:hover:bg-surface";

/** Editörde açılabilen (metin kabul edilen) uzantılar — boş durum kartları bunlardan seçilir. */
const TEXT_EXT = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs", "css", "scss", "sass", "less", "html", "htm", "json", "md", "txt",
  "xml", "yml", "yaml", "toml", "ini", "env", "log", "py", "rb", "go", "rs", "java", "c", "h", "cpp", "hpp",
  "cs", "php", "sh", "bat", "sql", "csv", "svg",
]);

const extOf = (p: string) => (p.includes(".") ? (p.split(".").pop() ?? "").toLowerCase() : "");

/** Uzantıya göre renkli dosya ikonu (IDE görünümlü tree için). */
function FileIcon({ path, size = 14 }: { path: string; size?: number }) {
  const ext = extOf(path);
  const name = (path.split("/").pop() ?? "").toLowerCase();
  if (["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico"].includes(ext)) return <Image size={size} className="shrink-0 text-purple-400" />;
  if (ext === "ts" || ext === "tsx") return <FileCode size={size} className="shrink-0 text-sky-400" />;
  if (["js", "jsx", "mjs", "cjs"].includes(ext)) return <FileCode size={size} className="shrink-0 text-yellow-500" />;
  if (["css", "scss", "sass", "less"].includes(ext)) return <Palette size={size} className="shrink-0 text-blue-400" />;
  if (ext === "html" || ext === "htm") return <Globe size={size} className="shrink-0 text-orange-500" />;
  if (ext === "json") return <Braces size={size} className="shrink-0 text-rose-400" />;
  if (ext === "md" || name === "license" || name === "readme") return <FileText size={size} className="shrink-0 text-slate-400" />;
  if (ext === "svg") return <Image size={size} className="shrink-0 text-amber-400" />;
  return <File size={size} className="shrink-0 text-muted" />;
}

/** Düz yol listesinden klasör ağacı kurar: klasörler önce, alfabetik (tr). */
function buildTree(entries: Entry[]): TreeNode {
  const root: TreeNode = { name: "", path: "", kind: "dir", size: 0, children: [] };
  const dirs = new Map<string, TreeNode>([["", root]]);
  const ensure = (path: string): TreeNode => {
    const found = dirs.get(path);
    if (found) return found;
    const parent = ensure(path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
    const node: TreeNode = { name: path.split("/").pop() ?? path, path, kind: "dir", size: 0, children: [] };
    parent.children.push(node);
    dirs.set(path, node);
    return node;
  };
  for (const e of entries) {
    const parts = e.path.split("/");
    const name = parts.pop() ?? e.path;
    ensure(parts.join("/")).children.push({ name, path: e.path, kind: "file", size: e.size, children: [] });
  }
  const sortRec = (n: TreeNode) => {
    n.children.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, "tr") : a.kind === "dir" ? -1 : 1));
    n.children.forEach(sortRec);
  };
  sortRec(root);
  return root;
}

function TreeRow({
  node,
  depth,
  collapsed,
  sel,
  onToggle,
  onOpen,
}: {
  node: TreeNode;
  depth: number;
  collapsed: Set<string>;
  sel: string | null;
  onToggle: (p: string) => void;
  onOpen: (p: string) => void;
}) {
  const isDir = node.kind === "dir";
  const open = !collapsed.has(node.path);
  return (
    <>
      <button
        onClick={() => (isDir ? onToggle(node.path) : onOpen(node.path))}
        style={{ paddingLeft: 6 + depth * 14 }}
        title={isDir ? node.path : `${node.path} (${formatSize(node.size)})`}
        className={cn(
          "flex w-full items-center gap-1.5 rounded-lg py-1.5 pr-2 text-left text-xs transition-colors",
          sel === node.path ? "bg-surface font-medium text-fg ring-1 ring-line" : "text-muted hover:bg-hover hover:text-fg",
        )}
      >
        {isDir ? open ? <ChevronDown size={13} className="shrink-0 opacity-70" /> : <ChevronRight size={13} className="shrink-0 opacity-70" /> : <span className="w-[13px] shrink-0" />}
        {isDir ? open ? <FolderOpen size={14} className="shrink-0" /> : <Folder size={14} className="shrink-0" /> : <FileIcon path={node.path} />}
        <span className="min-w-0 flex-1 truncate">{node.name}</span>
        {!isDir && <span className="shrink-0 text-[10px] text-muted">{formatSize(node.size)}</span>}
      </button>
      {isDir && open && node.children.map((c) => <TreeRow key={c.path} node={c} depth={depth + 1} collapsed={collapsed} sel={sel} onToggle={onToggle} onOpen={onOpen} />)}
    </>
  );
}

/**
 * Sağ panelin "Dosyalar" sekmesi: ajan sandbox'ının (/workspace) dosyalarını IDE tarzı
 * ağaç görünümünde gezinme, açma, düzenleme ve indirme. Liste 4 sn'de bir kendiliğinden
 * tazelenir (terminal kapalıysa durur). CodePanel'in sekme çubuğundan açılır.
 */
export function FilesPanel() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [listError, setListError] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [content, setContent] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fileError, setFileError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  /** Kullanıcının kapatmış olduğu klasörler (yeni klasörler varsayılan açık gelir). */
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const okRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const r = await bridgeCall("ls", { path: "", recursive: true });
      const list = ((r.entries as Entry[]) ?? []).filter((e) => e.kind === "file");
      list.sort((a, b) => a.path.localeCompare(b.path, "tr"));
      setEntries(list);
      setListError("");
      okRef.current = true;
    } catch (e) {
      setListError(e instanceof Error ? e.message : String(e));
      okRef.current = false;
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Liste otomatik tazeleme: yalnızca son çağrı başarılıysa (terminal kapalıyken boşuna pinge basmaz).
  useEffect(() => {
    const t = setInterval(() => {
      if (okRef.current) void refresh();
    }, 4000);
    return () => clearInterval(t);
  }, [refresh]);

  const openFile = useCallback(async (path: string) => {
    setSel(path);
    setLoading(true);
    setFileError("");
    setContent(null);
    try {
      const r = await bridgeCall("read", { path });
      const text = String(r.text ?? "");
      setContent(text);
      setDraft(text);
      setTruncated(!!r.truncated);
    } catch (e) {
      setFileError(e instanceof Error ? e.message : String(e));
      setDraft("");
    } finally {
      setLoading(false);
    }
  }, []);

  const save = useCallback(async () => {
    if (!sel) return;
    setSaving(true);
    try {
      await bridgeCall("write", { files: [{ path: sel, content: draft }] });
      setContent(draft);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (e) {
      setFileError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [sel, draft]);

  const download = () => {
    if (!sel) return;
    const name = sel.split("/").pop() ?? sel;
    const url = URL.createObjectURL(new Blob([draft], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };

  const toggleDir = useCallback((p: string) => {
    setCollapsed((s) => {
      const n = new Set(s);
      if (n.has(p)) n.delete(p);
      else n.add(p);
      return n;
    });
  }, []);

  const tree = useMemo(() => (entries ? buildTree(entries) : null), [entries]);
  /** Boş durum kartları: ilk metin dosyaları. */
  const quick = useMemo(() => (entries ?? []).filter((e) => TEXT_EXT.has(extOf(e.path))).slice(0, 3), [entries]);

  const dirty = sel !== null && content !== null && draft !== content;

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col bg-bg">
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
        <FolderOpen size={13} className="shrink-0 text-muted" />
        <span className="text-[10px] font-semibold uppercase tracking-widest text-muted">Dosyalar</span>
        <span className="truncate font-mono text-[11px] text-muted/70">/workspace</span>
        <button onClick={() => void refresh()} title="Yenile" aria-label="Yenile" className="ml-auto flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-fg">
          <RefreshCw size={13} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Dosya ağacı */}
        <div className="w-56 shrink-0 overflow-y-auto border-r border-line p-2 md:w-64">
          {entries === null && !listError && (
            <div className="flex items-center gap-2 px-2 py-3 text-xs text-muted">
              <Loader2 size={13} className="animate-spin" /> Yükleniyor…
            </div>
          )}
          {listError && (
            <div className="px-2 py-3 text-xs leading-5 text-muted">
              <AlertCircle size={14} className="mb-1 text-red-500" />
              {listError}
            </div>
          )}
          {entries?.length === 0 && !listError && (
            <div className="px-2 py-3 text-xs leading-5 text-muted">Çalışma alanı boş. Ajan bir dosya yazınca burada görünür.</div>
          )}
          {tree?.children.map((c) => (
            <TreeRow key={c.path} node={c} depth={0} collapsed={collapsed} sel={sel} onToggle={toggleDir} onOpen={(p) => void openFile(p)} />
          ))}
          {!!entries && entries.length >= 500 && <div className="px-2 py-2 text-[10px] text-muted">Liste kısaltıldı (500 dosya sınırı).</div>}
        </div>

        {/* Görüntüleyici */}
        <div className="flex min-w-0 flex-1 flex-col">
          {!sel && (
            <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
              <Landmark size={42} strokeWidth={1.5} className="text-muted/40" />
              <div>
                <p className="text-sm font-medium text-fg">Keşfetmeye başla</p>
                <p className="mt-1 text-xs text-muted">Aşağıdan bir dosya seç veya dosya ağacından seç</p>
              </div>
              {quick.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2">
                  {quick.map((f) => (
                    <button key={f.path} onClick={() => void openFile(f.path)} title={f.path} className="flex items-center gap-2 rounded-xl bg-surface px-4 py-2.5 ring-1 ring-line transition-colors hover:bg-hover">
                      <FileIcon path={f.path} size={15} />
                      <span className="text-xs font-medium text-fg">{f.path.split("/").pop()}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {sel && loading && (
            <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted">
              <Loader2 size={15} className="animate-spin" /> Açılıyor…
            </div>
          )}
          {sel && !loading && fileError && (
            <div className="flex flex-1 items-center justify-center px-6 text-center text-sm leading-6 text-red-500">{fileError}</div>
          )}
          {sel && !loading && !fileError && (
            <>
              <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
                <FileIcon path={sel} size={14} />
                <span className="min-w-0 flex-1 truncate font-mono text-xs" title={sel}>
                  {sel}
                </span>
                {truncated && <span className="shrink-0 text-[10px] text-muted">ilk bölüm gösteriliyor</span>}
                <button onClick={download} title="Dosyayı indir" className={smallBtn}>
                  <Download size={13} /> <span className="max-sm:hidden">İndir</span>
                </button>
                <button onClick={() => void save()} disabled={!dirty || saving} title="Sandbox'a kaydet" className={smallBtn}>
                  {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                  <span className="max-sm:hidden">{saved ? "Kaydedildi" : "Kaydet"}</span>
                </button>
              </div>
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                spellCheck={false}
                aria-label="Dosya içeriği"
                className="min-h-0 flex-1 resize-none bg-side p-4 font-mono text-[13px] leading-6 outline-none"
              />
              {dirty && <div className="shrink-0 border-t border-line px-3 py-1 text-[11px] text-muted">Kaydedilmemiş değişiklikler var</div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}