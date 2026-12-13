import { useEffect, useRef, useState } from "react";
import { Check, PanelLeft, Pencil, Plus, Search, Settings as SettingsIcon, Trash2, X } from "lucide-react";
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
        className="w-full rounded-xl bg-bg px-2.5 py-1.5 text-sm outline-none ring-1 ring-fg/30"
      />
    );
  }

  return (
    <div
      className={cn(
        "group relative flex h-8 items-center rounded-lg transition-colors duration-150",
        active ? "bg-hover" : "hover:bg-hover",
      )}
    >
      <button onClick={onSelect} className="min-w-0 flex-1 truncate px-2 text-left text-sm" title={c.title}>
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
        <div
          className={cn(
            "hidden items-center pr-1 group-focus-within:flex group-hover:flex",
            active && "max-md:flex",
          )}
        >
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
          open ? "w-[17rem] translate-x-0 shadow-2xl md:shadow-none" : "w-[17rem] -translate-x-full md:w-0 md:translate-x-0 md:border-r-0",
        )}
      >
       <div
        className={cn(
          "flex h-full w-[17rem] flex-col transition-[opacity,translate] duration-300 ease-smooth",
          open ? "translate-x-0 opacity-100 delay-75" : "opacity-100 md:-translate-x-4 md:opacity-0",
        )}
       >
        <div className="flex h-14 shrink-0 items-center justify-between pl-4 pr-2">
          <span className="text-base font-semibold tracking-tight">Sentez</span>
          <button
            onClick={onClose}
            aria-label="Kenar çubuğunu kapat"
            title="Kenar çubuğunu kapat"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-hover hover:text-fg"
          >
            <PanelLeft size={18} />
          </button>
        </div>

        <nav className="space-y-px px-2">
          <button onClick={onNew} className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-sm transition-colors hover:bg-hover">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-ink-fg">
              <Plus size={15} />
            </span>
            Yeni sohbet
          </button>
          <button onClick={onSearch} className="group flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-sm transition-colors hover:bg-hover">
            <span className="flex h-6 w-6 items-center justify-center">
              <Search size={16} />
            </span>
            <span className="flex-1 text-left">Ara</span>
            <kbd className="font-sans text-xs text-muted opacity-0 group-hover:opacity-100 max-md:hidden">Ctrl K</kbd>
          </button>
        </nav>

        <div className="mt-6 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {groups.length === 0 ? (
            <div className="px-2 text-xs leading-5 text-muted">
              Henüz sohbet yok.
              <br />
              İlk mesajını yazarak başla.
            </div>
          ) : (
            groups.map((g) => (
              <div key={g.label} className="mb-4">
                <div className="px-2 pb-2 text-xs text-muted">{g.label}</div>
                <div className="space-y-px">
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

        <div className="p-2">
          <button
            onClick={onSettings}
            className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left text-sm transition-colors hover:bg-hover"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hover">
              {userName ? userName.charAt(0).toLocaleUpperCase("tr") : <SettingsIcon size={16} />}
            </span>
            <span className="min-w-0 flex-1 truncate">{userName || "Ayarlar"}</span>
            {userName && <SettingsIcon size={16} className="text-muted" />}
          </button>
        </div>
       </div>
      </aside>
    </>
  );
}
