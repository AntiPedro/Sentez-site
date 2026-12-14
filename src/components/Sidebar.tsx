import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BarChart3,
  Check,
  ChevronRight,
  Cloud,
  CloudOff,
  Folder as FolderIcon,
  FolderMinus,
  FolderPlus,
  Loader2,
  MoreHorizontal,
  PanelLeft,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings as SettingsIcon,
  Trash2,
  X,
} from "lucide-react";
import type { Conversation, Folder } from "../types";
import type { SyncStatus } from "../lib/useSync";
import { groupLabel, loadJSON, saveJSON } from "../lib/utils";
import { cn } from "../utils/cn";

type Props = {
  open: boolean;
  convs: Conversation[];
  folders: Folder[];
  activeId: string | null;
  onNew: () => void;
  onSelect: (id: string) => void;
  onSearch: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onTogglePin: (id: string) => void;
  onMove: (id: string, folderId: string | null) => void;
  onCreateFolder: (name: string) => string | null;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onClose: () => void;
  userName: string;
  onSettings: () => void;
  account: { email: string | null; configured: boolean; status: SyncStatus; onClick: () => void };
  usageToday: { msgs: number; tokens: number };
  onUsage: () => void;
};

const menuItem = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-hover";

function ConvMenu({
  anchor,
  conv,
  folders,
  onClose,
  onTogglePin,
  onMove,
  onRename,
  onDelete,
  onNewFolder,
}: {
  anchor: DOMRect;
  conv: Conversation;
  folders: Folder[];
  onClose: () => void;
  onTogglePin: () => void;
  onMove: (folderId: string | null) => void;
  onRename: () => void;
  onDelete: () => void;
  onNewFolder: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: anchor.left, top: anchor.bottom + 4 });

  useEffect(() => {
    const el = ref.current;
    if (el) {
      const r = el.getBoundingClientRect();
      const left = Math.max(8, Math.min(anchor.right - r.width, window.innerWidth - r.width - 8));
      const top = anchor.bottom + 4 + r.height > window.innerHeight - 8 ? Math.max(8, anchor.top - r.height - 4) : anchor.bottom + 4;
      setPos({ left, top });
    }
    const down = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", onClose);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={ref}
      style={{ left: pos.left, top: pos.top }}
      className="animate-fade-in fixed z-[70] max-h-[70vh] w-56 overflow-y-auto rounded-2xl border border-line bg-panel p-1.5 shadow-[var(--c-shadow)]"
    >
      <button className={menuItem} onClick={() => (onTogglePin(), onClose())}>
        {conv.pinned ? <PinOff size={15} className="text-muted" /> : <Pin size={15} className="text-muted" />}
        {conv.pinned ? "Sabitlemeyi kaldır" : "Sabitle"}
      </button>
      <button className={menuItem} onClick={() => (onRename(), onClose())}>
        <Pencil size={15} className="text-muted" />
        Yeniden adlandır
      </button>
      <div className="my-1 border-t border-line" />
      <div className="px-2.5 pb-1 pt-1.5 text-[11px] uppercase tracking-wide text-muted">Klasör</div>
      {folders.map((f) => (
        <button key={f.id} className={menuItem} onClick={() => (onMove(f.id), onClose())}>
          <FolderIcon size={15} className="text-muted" />
          <span className="flex-1 truncate">{f.name}</span>
          {conv.folderId === f.id && <Check size={14} />}
        </button>
      ))}
      <button className={menuItem} onClick={() => (onNewFolder(), onClose())}>
        <FolderPlus size={15} className="text-muted" />
        Yeni klasör…
      </button>
      {conv.folderId && (
        <button className={menuItem} onClick={() => (onMove(null), onClose())}>
          <FolderMinus size={15} className="text-muted" />
          Klasörden çıkar
        </button>
      )}
      <div className="my-1 border-t border-line" />
      <button className={cn(menuItem, "text-red-500")} onClick={() => (onDelete(), onClose())}>
        <Trash2 size={15} />
        Sil
      </button>
    </div>,
    document.body,
  );
}

function Item({
  c,
  active,
  folders,
  onSelect,
  onDelete,
  onRename,
  onTogglePin,
  onMove,
  onNewFolder,
}: {
  c: Conversation;
  active: boolean;
  folders: Folder[];
  onSelect: () => void;
  onDelete: () => void;
  onRename: (t: string) => void;
  onTogglePin: () => void;
  onMove: (folderId: string | null) => void;
  onNewFolder: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [menu, setMenu] = useState<DOMRect | null>(null);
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
        active || menu ? "bg-hover" : "hover:bg-hover",
      )}
    >
      <button onClick={onSelect} className="flex min-w-0 flex-1 items-center gap-1.5 px-2 text-left text-sm" title={c.title}>
        {c.pinned && <Pin size={11} className="shrink-0 text-muted" />}
        <span className="truncate">{c.title}</span>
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
        <div className={cn("hidden items-center pr-1 group-focus-within:flex group-hover:flex", (active || menu) && "max-md:flex", menu && "flex")}>
          <button
            aria-label="Sohbet seçenekleri"
            title="Seçenekler"
            aria-haspopup="menu"
            onClick={(e) => setMenu(e.currentTarget.getBoundingClientRect())}
            className="flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-bg hover:text-fg"
          >
            <MoreHorizontal size={15} />
          </button>
        </div>
      )}
      {menu && (
        <ConvMenu
          anchor={menu}
          conv={c}
          folders={folders}
          onClose={() => setMenu(null)}
          onTogglePin={onTogglePin}
          onMove={onMove}
          onRename={() => {
            setTitle(c.title);
            setEditing(true);
          }}
          onDelete={() => setConfirm(true)}
          onNewFolder={onNewFolder}
        />
      )}
    </div>
  );
}

function NameInput({ initial = "", placeholder, onDone, onCancel }: { initial?: string; placeholder: string; onDone: (v: string) => void; onCancel: () => void }) {
  const [v, setV] = useState(initial);
  const done = useRef(false);
  const finish = (ok: boolean) => {
    if (done.current) return;
    done.current = true;
    if (ok && v.trim()) onDone(v);
    else onCancel();
  };
  return (
    <input
      autoFocus
      value={v}
      placeholder={placeholder}
      maxLength={40}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(true);
        if (e.key === "Escape") finish(false);
      }}
      className="h-8 w-full rounded-lg bg-bg px-2.5 text-sm outline-none ring-1 ring-fg/30"
    />
  );
}

const COLLAPSED_KEY = "sentez:collapsed";

export function Sidebar({
  open,
  convs,
  folders,
  activeId,
  onNew,
  onSelect,
  onSearch,
  onDelete,
  onRename,
  onTogglePin,
  onMove,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onClose,
  userName,
  onSettings,
  account,
  usageToday,
  onUsage,
}: Props) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => loadJSON(COLLAPSED_KEY, {}));
  const [creating, setCreating] = useState<null | { moveId?: string }>(null);
  const [renamingFolder, setRenamingFolder] = useState<string | null>(null);
  const [confirmFolder, setConfirmFolder] = useState<string | null>(null);

  useEffect(() => saveJSON(COLLAPSED_KEY, collapsed), [collapsed]);
  const toggle = (id: string) => setCollapsed((c) => ({ ...c, [id]: !c[id] }));

  const sorted = [...convs].sort((a, b) => b.updatedAt - a.updatedAt);
  const folderIds = new Set(folders.map((f) => f.id));
  const pinned = sorted.filter((c) => c.pinned);
  const rest = sorted.filter((c) => !c.pinned);
  const inFolder = (id: string) => rest.filter((c) => c.folderId === id);
  const loose = rest.filter((c) => !c.folderId || !folderIds.has(c.folderId));
  const groups: { label: string; items: Conversation[] }[] = [];
  for (const c of loose) {
    const label = groupLabel(c.updatedAt);
    const g = groups.find((x) => x.label === label);
    if (g) g.items.push(c);
    else groups.push({ label, items: [c] });
  }

  const renderItem = (c: Conversation) => (
    <Item
      key={c.id}
      c={c}
      active={c.id === activeId}
      folders={folders}
      onSelect={() => onSelect(c.id)}
      onDelete={() => onDelete(c.id)}
      onRename={(t) => onRename(c.id, t)}
      onTogglePin={() => onTogglePin(c.id)}
      onMove={(fid) => onMove(c.id, fid)}
      onNewFolder={() => setCreating({ moveId: c.id })}
    />
  );

  const AccountIcon = !account.configured ? CloudOff : account.status === "syncing" ? Loader2 : Cloud;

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

          <div className="mt-5 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            {pinned.length > 0 && (
              <div className="mb-4">
                <div className="flex items-center gap-1.5 px-2 pb-2 text-xs text-muted">
                  <Pin size={11} />
                  Sabitlenenler
                </div>
                <div className="space-y-px">{pinned.map(renderItem)}</div>
              </div>
            )}

            <div className="mb-4">
              <div className="group/f flex items-center justify-between px-2 pb-1.5 text-xs text-muted">
                <span>Klasörler</span>
                <button
                  onClick={() => setCreating({})}
                  aria-label="Yeni klasör"
                  title="Yeni klasör"
                  className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-hover hover:text-fg"
                >
                  <FolderPlus size={13} />
                </button>
              </div>
              {creating && (
                <div className="mb-1 px-0.5">
                  <NameInput
                    placeholder="Klasör adı"
                    onCancel={() => setCreating(null)}
                    onDone={(name) => {
                      const id = onCreateFolder(name);
                      if (id && creating.moveId) onMove(creating.moveId, id);
                      setCreating(null);
                    }}
                  />
                </div>
              )}
              {folders.length === 0 && !creating && <div className="px-2 text-xs leading-5 text-muted/80">Sohbetlerini düzenlemek için klasör oluştur.</div>}
              {folders.map((f) => {
                const items = inFolder(f.id);
                const isOpen = !collapsed[f.id];
                return (
                  <div key={f.id} className="mb-0.5">
                    {renamingFolder === f.id ? (
                      <NameInput
                        initial={f.name}
                        placeholder="Klasör adı"
                        onCancel={() => setRenamingFolder(null)}
                        onDone={(n) => (onRenameFolder(f.id, n), setRenamingFolder(null))}
                      />
                    ) : (
                      <div className="group flex h-8 items-center rounded-lg hover:bg-hover">
                        <button onClick={() => toggle(f.id)} className="flex min-w-0 flex-1 items-center gap-1.5 px-2 text-left text-sm" aria-expanded={isOpen}>
                          <ChevronRight size={13} className={cn("shrink-0 text-muted transition-transform duration-200", isOpen && "rotate-90")} />
                          <FolderIcon size={14} className="shrink-0 text-muted" />
                          <span className="truncate">{f.name}</span>
                          <span className="ml-auto text-[11px] text-muted">{items.length || ""}</span>
                        </button>
                        {confirmFolder === f.id ? (
                          <div className="flex items-center gap-0.5 pr-1.5">
                            <span className="mr-1 text-xs text-muted">Sil?</span>
                            <button
                              aria-label="Klasörü sil"
                              onClick={() => (onDeleteFolder(f.id), setConfirmFolder(null))}
                              className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-ink-fg hover:opacity-85"
                            >
                              <Check size={13} />
                            </button>
                            <button aria-label="Vazgeç" onClick={() => setConfirmFolder(null)} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-bg">
                              <X size={13} />
                            </button>
                          </div>
                        ) : (
                          <div className="hidden items-center pr-1 group-focus-within:flex group-hover:flex">
                            <button aria-label="Klasörü yeniden adlandır" title="Yeniden adlandır" onClick={() => setRenamingFolder(f.id)} className="flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-bg hover:text-fg">
                              <Pencil size={12} />
                            </button>
                            <button aria-label="Klasörü sil" title="Klasörü sil (sohbetler silinmez)" onClick={() => setConfirmFolder(f.id)} className="flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-bg hover:text-fg">
                              <Trash2 size={12} />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                    {isOpen && items.length > 0 && <div className="ml-3 space-y-px border-l border-line pl-1.5">{items.map(renderItem)}</div>}
                  </div>
                );
              })}
            </div>

            {groups.length === 0 && pinned.length === 0 && folders.every((f) => inFolder(f.id).length === 0) ? (
              <div className="px-2 text-xs leading-5 text-muted">
                Henüz sohbet yok.
                <br />
                İlk mesajını yazarak başla.
              </div>
            ) : (
              groups.map((g) => (
                <div key={g.label} className="mb-4">
                  <div className="px-2 pb-2 text-xs text-muted">{g.label}</div>
                  <div className="space-y-px">{g.items.map(renderItem)}</div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-px p-2">
            <button
              onClick={account.onClick}
              className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm transition-colors hover:bg-hover"
              title={account.email ? `${account.email} · ${account.status === "error" ? "eşitleme hatası" : "eşitleniyor"}` : "Giriş yap ve cihazlar arası eşitle"}
            >
              <span className="flex h-6 w-6 items-center justify-center text-muted">
                <AccountIcon size={16} className={cn(account.status === "syncing" && "animate-spin", account.status === "error" && "text-red-500")} />
              </span>
              <span className="min-w-0 flex-1 truncate">{account.email ?? "Giriş yap · eşitle"}</span>
              {account.email && account.status === "idle" && <Check size={13} className="text-muted" />}
            </button>
            <button
              onClick={onUsage}
              className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-left text-xs text-muted transition-colors hover:bg-hover hover:text-fg"
            >
              <span className="flex h-6 w-6 items-center justify-center">
                <BarChart3 size={14} />
              </span>
              <span className="truncate">
                Bugün: {usageToday.msgs} yanıt · ~{usageToday.tokens >= 1000 ? `${(usageToday.tokens / 1000).toFixed(1)}k` : usageToday.tokens} token
              </span>
            </button>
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
