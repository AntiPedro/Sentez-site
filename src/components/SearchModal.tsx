import { useEffect, useMemo, useState } from "react";
import { MessageSquare, Search, X } from "lucide-react";
import type { Conversation } from "../types";

type Props = {
  convs: Conversation[];
  onClose: () => void;
  onSelect: (id: string) => void;
};

export function SearchModal({ convs, onClose, onSelect }: Props) {
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    const sorted = [...convs].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!term) return sorted.slice(0, 12).map((c) => ({ c, snippet: "" }));
    const out: { c: Conversation; snippet: string }[] = [];
    for (const c of sorted) {
      if (c.title.toLowerCase().includes(term)) {
        out.push({ c, snippet: "" });
        continue;
      }
      const hit = c.messages.find((m) => m.content.toLowerCase().includes(term));
      if (hit) {
        const i = hit.content.toLowerCase().indexOf(term);
        const start = Math.max(0, i - 30);
        out.push({ c, snippet: (start > 0 ? "…" : "") + hit.content.slice(start, i + 70).replace(/\s+/g, " ") });
      }
    }
    return out;
  }, [q, convs]);

  useEffect(() => setCursor(0), [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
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

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/30 p-4 pt-[12vh] backdrop-blur-sm" onMouseDown={onClose}>
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="animate-pop w-full max-w-xl overflow-hidden rounded-3xl border border-line bg-bg shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <Search size={18} className="text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Sohbetlerde ara…"
            className="flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
          />
          <button onClick={onClose} aria-label="Kapat" className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-fg">
            <X size={16} />
          </button>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted">
              {convs.length === 0 ? "Henüz kayıtlı sohbet yok." : "Sonuç bulunamadı."}
            </div>
          ) : (
            results.map(({ c, snippet }, i) => (
              <button
                key={c.id}
                onClick={() => onSelect(c.id)}
                onMouseEnter={() => setCursor(i)}
                className={`flex w-full items-start gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
                  i === cursor ? "bg-surface" : ""
                }`}
              >
                <MessageSquare size={16} className="mt-0.5 shrink-0 text-muted" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{c.title}</span>
                  {snippet && <span className="block truncate text-xs text-muted">{snippet}</span>}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
