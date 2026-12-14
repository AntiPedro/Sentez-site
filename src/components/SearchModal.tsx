import { useEffect, useMemo, useState } from "react";
import { Folder as FolderIcon, MessageSquare, Pin, Search, X } from "lucide-react";
import type { Conversation, Folder } from "../types";
import { Modal } from "./Modal";
import { cn } from "../utils/cn";

type Props = {
  convs: Conversation[];
  folders: Folder[];
  onClose: () => void;
  onSelect: (id: string) => void;
};

export function SearchModal({ convs, folders, onClose, onSelect }: Props) {
  return (
    <Modal onClose={onClose} align="top" className="max-w-xl rounded-3xl">
      {(close) => <SearchBody convs={convs} folders={folders} onClose={close} onSelect={onSelect} />}
    </Modal>
  );
}

type Filter = "all" | "pinned" | string;

function Highlight({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  const i = text.toLocaleLowerCase("tr").indexOf(term);
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-fg/15 px-0.5 text-inherit">{text.slice(i, i + term.length)}</mark>
      {text.slice(i + term.length)}
    </>
  );
}

function SearchBody({ convs, folders, onClose, onSelect }: Props) {
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const folderName = useMemo(() => new Map(folders.map((f) => [f.id, f.name])), [folders]);

  const results = useMemo(() => {
    const term = q.trim().toLocaleLowerCase("tr");
    const pool = convs
      .filter((c) => (filter === "all" ? true : filter === "pinned" ? c.pinned : c.folderId === filter))
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt);
    if (!term) return pool.slice(0, 20).map((c) => ({ c, snippet: "", hits: 0 }));
    const out: { c: Conversation; snippet: string; hits: number }[] = [];
    for (const c of pool) {
      const titleHit = c.title.toLocaleLowerCase("tr").includes(term);
      let snippet = "";
      let hits = 0;
      for (const m of c.messages) {
        const low = m.content.toLocaleLowerCase("tr");
        const i = low.indexOf(term);
        if (i < 0) continue;
        hits++;
        if (!snippet) {
          const start = Math.max(0, i - 30);
          snippet = (start > 0 ? "…" : "") + m.content.slice(start, i + 90).replace(/\s+/g, " ");
        }
      }
      if (titleHit || hits) out.push({ c, snippet, hits });
    }
    return out;
  }, [q, convs, filter]);

  useEffect(() => setCursor(0), [q, filter]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setCursor((c) => Math.min(c + 1, Math.max(results.length - 1, 0)));
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setCursor((c) => Math.max(c - 1, 0));
      }
      if (e.key === "Enter" && results[cursor]) {
        onSelect(results[cursor].c.id);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [results, cursor, onClose, onSelect]);

  const term = q.trim().toLocaleLowerCase("tr");
  const chips: { id: Filter; label: string; icon?: React.ReactNode }[] = [
    { id: "all", label: "Tümü" },
    ...(convs.some((c) => c.pinned) ? [{ id: "pinned", label: "Sabitlenenler", icon: <Pin size={11} /> }] : []),
    ...folders.map((f) => ({ id: f.id, label: f.name, icon: <FolderIcon size={11} /> })),
  ];

  return (
    <>
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <Search size={18} className="text-muted" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Sohbetlerde ve mesajlarda ara…"
          className="flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
        />
        <button onClick={onClose} aria-label="Kapat" className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-fg">
          <X size={16} />
        </button>
      </div>
      {chips.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto border-b border-line px-4 py-2 [&::-webkit-scrollbar]:hidden">
          {chips.map((ch) => (
            <button
              key={ch.id}
              onClick={() => setFilter(ch.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs transition-colors",
                filter === ch.id ? "bg-ink text-ink-fg" : "bg-surface text-muted ring-1 ring-line hover:text-fg",
              )}
            >
              {ch.icon}
              {ch.label}
            </button>
          ))}
        </div>
      )}
      <div className="max-h-[50vh] overflow-y-auto p-2">
        {results.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-muted">
            {convs.length === 0 ? "Henüz kayıtlı sohbet yok." : "Sonuç bulunamadı."}
          </div>
        ) : (
          results.map(({ c, snippet, hits }, i) => (
            <button
              key={c.id}
              onClick={() => onSelect(c.id)}
              onMouseEnter={() => setCursor(i)}
              className={cn("flex w-full items-start gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors duration-150", i === cursor && "bg-surface")}
            >
              <MessageSquare size={16} className="mt-0.5 shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  {c.pinned && <Pin size={11} className="shrink-0 text-muted" />}
                  <span className="block truncate text-sm font-medium">
                    <Highlight text={c.title} term={term} />
                  </span>
                </span>
                {snippet && (
                  <span className="block truncate text-xs text-muted">
                    <Highlight text={snippet} term={term} />
                  </span>
                )}
              </span>
              <span className="mt-0.5 flex shrink-0 items-center gap-2 text-[11px] text-muted">
                {c.folderId && folderName.get(c.folderId) && (
                  <span className="inline-flex max-w-24 items-center gap-1 truncate">
                    <FolderIcon size={11} />
                    {folderName.get(c.folderId)}
                  </span>
                )}
                {hits > 1 && <span>{hits} eşleşme</span>}
              </span>
            </button>
          ))
        )}
      </div>
    </>
  );
}
