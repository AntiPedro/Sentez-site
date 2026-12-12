import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Image as ImageIcon, RefreshCw, Sparkles, Waves, Zap, Wind, AlertCircle } from "lucide-react";
import type { ApiModel } from "../types";
import { isImageModel, modelDescription, modelFamily, prettyName } from "../lib/models";
import { cn } from "../utils/cn";

export function FamilyIcon({ id, size = 16 }: { id: string; size?: number }) {
  switch (modelFamily(id)) {
    case "flow":
      return <Wind size={size} />;
    case "wave":
      return <Waves size={size} />;
    case "snap":
      return <Zap size={size} />;
    case "foto":
      return <ImageIcon size={size} />;
    default:
      return <Sparkles size={size} />;
  }
}

type Props = {
  models: ApiModel[];
  selected: string;
  onSelect: (id: string) => void;
  status: "loading" | "ok" | "error";
  onRefresh: () => void;
};

export function ModelPicker({ models, selected, onSelect, status, onRefresh }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const text = models.filter((m) => !isImageModel(m));
  const images = models.filter((m) => isImageModel(m));

  const Row = ({ m }: { m: ApiModel }) => (
    <button
      onClick={() => {
        onSelect(m.id);
        setOpen(false);
      }}
      className={cn(
        "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-hover",
        selected === m.id && "bg-surface",
      )}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-fg">
        <FamilyIcon id={m.id} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{prettyName(m.id)}</span>
        <span className="block truncate text-xs text-muted">{modelDescription(m.id)}</span>
      </span>
      {selected === m.id && <Check size={16} />}
    </button>
  );

  const Group = ({ title, list }: { title: string; list: ApiModel[] }) =>
    list.length ? (
      <div className="mb-1">
        <div className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wider text-muted">{title}</div>
        {list.map((m) => (
          <Row key={m.id} m={m} />
        ))}
      </div>
    ) : null;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex max-w-[200px] items-center gap-2 rounded-full bg-bg/70 py-1.5 pl-2.5 pr-2 text-[13px] font-medium ring-1 ring-line transition hover:bg-hover sm:max-w-none"
      >
        <FamilyIcon id={selected} size={14} />
        <span className="truncate">{prettyName(selected)}</span>
        <ChevronDown size={14} className={cn("shrink-0 text-muted transition", open && "rotate-180")} />
      </button>

      {open && (
        <div className="animate-pop absolute bottom-full right-0 z-40 mb-3 w-[min(340px,calc(100vw-2rem))] rounded-3xl border border-line bg-bg p-2 shadow-2xl shadow-black/10">
          <div className="max-h-[50vh] overflow-y-auto">
            <Group title="Metin modelleri" list={text} />
            <Group title="Görsel modeller" list={images} />
          </div>
          <div className="mt-1 flex items-center justify-between rounded-2xl bg-surface px-3 py-2 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              {status === "error" ? (
                <>
                  <AlertCircle size={13} /> API'ye ulaşılamadı, yerel liste
                </>
              ) : status === "loading" ? (
                "Modeller yükleniyor…"
              ) : (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> API'den yüklendi · {models.length} model
                </>
              )}
            </span>
            <button
              onClick={onRefresh}
              aria-label="Modelleri yenile"
              className="flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-hover hover:text-fg"
            >
              <RefreshCw size={13} className={cn(status === "loading" && "animate-spin")} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
