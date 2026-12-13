import { useEffect, useRef, useState } from "react";
import { Check, Pencil, Search, Settings as SettingsIcon, SquarePen, Trash2, X } from "lucide-react";
import type { Conversation } from "../types";
import { groupLabel } from "../lib/utils";
import { cn } from "../utils/cn";

type Props = {
  open: boolean;
  convs: Conversation[];
  activeId: string | null;
  onNew: () => void;
  onSelect: (id: string) => void;
  onSearch: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onClose: () => void;
  userName: string;
  onSettings: () => void;
};

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span
      className="flex items-center justify-center rounded-full bg-accent text-white"
      style={{ width: size, height: size }}
    >
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
        <path d="M17 7c-1.5-2-4-2.5-6-1.7C8.5 6.3 8.2 9 10.5 10.5c2.3 1.5 4.8 2 4.8 4.4 0 2.3-2.6 3.6-5 3.1-1.6-.3-2.8-1.2-3.5-2.3" />
      </svg>
    </span>
  );
}

function Item({
  c,
  active,
  onSelect,
  onDelete,
  onRename,
}: {
  c: Conversation;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onRename: (t: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [title, setTitle] = useState(c.title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const commit = () => {
    setEditing(false);
    if (title.trim() && title.trim() !== c.title) onRename(title);
    else setTitle(c.title);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={title}
        autoFocus
        onChange={(e) => setTitle(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setTitle(c.title);
            setEditing(false);
          }
        }}
        className="w-full rounded-2xl bg-bg px-3 py-2 text-sm outline-none ring-1 ring-fg/30"
      />
    );
  }

  return (
    <div
      className={cn(
        "group relative flex items-center rounded-2xl transition-colors duration-150",
        active ? "bg-hover" : "hover:bg-surface",
      )}
    >
      <button onClick={onSelect} className="min-w-0 flex-1 truncate px-3 py-2 text-left text-sm" title={c.title}>
        {c.title}
      </button>
      {confirm ? (
        <div className="flex items-center gap-0.5 pr-1.5">
          <span className="mr-1 text-xs text-muted">Sil?</span>
          <button
            aria-label="Silmeyi onayla"
            onClick={onDelete}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-ink-fg hover:opacity-85"
          >
            <Check size={13} />
          </button>
          <button
            aria-label="Vazgeç"
            onClick={() => setConfirm(false)}
            className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-bg"
          >
            <X size={13} />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-0.5 pr-1.5 opacity-0 transition focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100">
          <button
            aria-label="Yeniden adlandır"
            title="Yeniden adlandır"
            onClick={() => {
              setTitle(c.title);
              setEditing(true);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-bg hover:text-fg"
          >
            <Pencil size={13} />
          </button>
          <button
            aria-label="Sohbeti sil"
            title="Sil"
            onClick={() => setConfirm(true)}
            className="flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-bg hover:text-fg"
          >
            <Trash2 size={13} />
          </button>
        </div>
      )}
    </div>
  );
}

export function Sidebar({ open, convs, activeId, onNew, onSelect, onSearch, onDelete, onRename, onClose, userName, onSettings }: Props) {
  const sorted = [...convs].sort((a, b) => b.updatedAt - a.updatedAt);
  const groups: { label: string; items: Conversation[] }[] = [];
  for (const c of sorted) {
    const label = groupLabel(c.updatedAt);
    const g = groups.find((x) => x.label === label);
    if (g) g.items.push(c);
    else groups.push({ label, items: [c] });
  }

  return (
    <>
      <div
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px] transition-opacity duration-300 ease-smooth md:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <aside
        aria-hidden={!open}
        inert={!open}
        className={cn(
          "fixed inset-y-0 left-0 z-50 shrink-0 overflow-hidden bg-side will-change-[width,translate] md:static md:z-auto",
          "transition-[width,translate] duration-[380ms] ease-smooth",
          open ? "w-72 translate-x-0 shadow-2xl md:shadow-none" : "w-72 -translate-x-full md:w-0 md:translate-x-0",
        )}
      >
       <div
        className={cn(
          "flex h-full w-72 flex-col transition-[opacity,translate] duration-300 ease-smooth",
          open ? "translate-x-0 opacity-100 delay-75" : "opacity-100 md:-translate-x-4 md:opacity-0",
        )}
       >
        <div className="flex items-center gap-2.5 px-5 pb-3 pt-5">
          <Logo />
          <span className="text-xl font-semibold tracking-tight">Sentez</span>
        </div>

        <nav className="space-y-1 px-3">
          <button
            onClick={onNew}
            className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition hover:bg-hover"
          >
            <SquarePen size={16} />
            Yeni sohbet
          </button>
          <button
            onClick={onSearch}
            className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition hover:bg-hover"
          >
            <Search size={16} />
            <span className="flex-1 text-left">Sohbetlerde ara</span>
            <kbd className="rounded-md bg-bg px-1.5 py-0.5 font-sans text-[10px] text-muted ring-1 ring-line max-md:hidden">
              Ctrl K
            </kbd>
          </button>
        </nav>

        <div className="mt-5 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          {groups.length === 0 ? (
            <div className="mx-1 mt-2 rounded-2xl border border-dashed border-line px-4 py-6 text-center text-xs leading-5 text-muted">
              Henüz sohbet yok.
              <br />
              İlk mesajını yazarak başla.
            </div>
          ) : (
            groups.map((g) => (
              <div key={g.label} className="mb-4">
                <div className="px-3 pb-1.5 text-xs font-medium text-muted">{g.label}</div>
                <div className="space-y-0.5">
                  {g.items.map((c) => (
                    <Item
                      key={c.id}
                      c={c}
                      active={c.id === activeId}
                      onSelect={() => onSelect(c.id)}
                      onDelete={() => onDelete(c.id)}
                      onRename={(t) => onRename(c.id, t)}
                    />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="border-t border-line p-3">
          <button
            onClick={onSettings}
            className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm transition-colors hover:bg-hover"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hover text-xs font-semibold">
              {(userName || "S").charAt(0).toLocaleUpperCase("tr")}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium">{userName || "Profil ve ayarlar"}</span>
            <SettingsIcon size={16} className="text-muted" />
          </button>
        </div>
       </div>
      </aside>
    </>
  );
}
