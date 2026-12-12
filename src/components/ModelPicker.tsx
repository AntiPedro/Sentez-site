import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
import type { ApiModel, Effort } from "../types";
import { isImageModel, modelFamily, prettyName } from "../lib/models";
import { Popover } from "./Popover";
import { cn } from "../utils/cn";

export const EFFORTS: { value: Effort; label: string; badge?: string }[] = [
  { value: "low", label: "Düşük" },
  { value: "medium", label: "Orta", badge: "Önerilen" },
  { value: "high", label: "Yüksek" },
];

type Props = {
  models: ApiModel[];
  selected: string;
  onSelect: (id: string) => void;
  effort: Effort;
  onEffort: (e: Effort) => void;
};

type Sub = "effort" | "more" | null;

function version(id: string) {
  const m = id.match(/(\d+)(?!.*\d)/);
  return m ? parseInt(m[1], 10) : 0;
}

export function ModelPicker({ models, selected, onSelect, effort, onEffort }: Props) {
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState<Sub>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  const selectedImage = isImageModel(models.find((m) => m.id === selected));
  const effortLabel = EFFORTS.find((e) => e.value === effort)?.label;

  // Her ailenin en yeni sürümü ana menüde, eskileri "Diğer modeller" altında.
  const { primary, more } = useMemo(() => {
    const newest = new Map<string, ApiModel>();
    for (const m of models) {
      const fam = modelFamily(m.id) === "other" ? m.id : modelFamily(m.id);
      const cur = newest.get(fam);
      if (!cur || version(m.id) > version(cur.id)) newest.set(fam, m);
    }
    const keep = new Set([...newest.values()].map((m) => m.id));
    const sortFn = (a: ApiModel, b: ApiModel) =>
      Number(isImageModel(a)) - Number(isImageModel(b)) || version(b.id) - version(a.id);
    return {
      primary: models.filter((m) => keep.has(m.id)).sort(sortFn),
      more: models.filter((m) => !keep.has(m.id)).sort(sortFn),
    };
  }, [models]);

  const close = () => {
    setOpen(false);
    setSub(null);
  };

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const hoverSub = (s: Sub) => {
    window.clearTimeout(closeTimer.current);
    setSub(s);
  };
  const leaveSub = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setSub(null), 160);
  };

  const modelRow = (m: ApiModel) => {
    const active = selected === m.id;
    return (
      <button
        key={m.id}
        onClick={() => {
          onSelect(m.id);
          close();
        }}
        className={cn(
          "flex w-full items-center justify-between gap-6 rounded-xl px-3 py-2 text-left text-sm transition-colors duration-150 hover:bg-hover",
          active && "font-medium",
        )}
      >
        <span className="truncate">{prettyName(m.id)}</span>
        <Check
          size={15}
          className={cn("shrink-0 transition-all duration-200", active ? "scale-100 opacity-100" : "scale-50 opacity-0")}
        />
      </button>
    );
  };

  const effortList = (
    <>
      <p className="px-3 pb-1.5 pt-1.5 text-[13px] leading-snug text-muted">
        Yüksek çaba daha kapsamlı yanıtlar verir, ancak daha uzun sürer ve limitlerinizi daha hızlı tüketir.
      </p>
      {EFFORTS.map((e) => {
        const active = effort === e.value;
        return (
          <button
            key={e.value}
            onClick={() => {
              onEffort(e.value);
              close();
            }}
            className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors duration-150 hover:bg-hover"
          >
            <span className="flex items-center gap-2">
              <span className={cn(active && "font-medium")}>{e.label}</span>
              {e.badge && (
                <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-muted">{e.badge}</span>
              )}
            </span>
            <Check
              size={15}
              className={cn("shrink-0 transition-all duration-200", active ? "scale-100 opacity-100" : "scale-50 opacity-0")}
            />
          </button>
        );
      })}
    </>
  );

  const moreList = <>{more.map(modelRow)}</>;

  // Masaüstü: ana menünün soluna açılan alt menü
  const flyout = (visible: boolean, children: React.ReactNode, width: string) => (
    <div
      inert={!visible}
      onMouseEnter={() => visible && window.clearTimeout(closeTimer.current)}
      className={cn(
        "absolute bottom-0 right-full z-40 mr-3 hidden rounded-2xl border border-line bg-panel p-1.5 shadow-[var(--c-shadow)] sm:block",
        "origin-bottom-right transition-[opacity,transform] duration-200 ease-out-soft",
        visible ? "translate-x-0 scale-100 opacity-100" : "pointer-events-none translate-x-2 scale-95 opacity-0",
        width,
      )}
    >
      <div className="max-h-[50vh] overflow-y-auto">{children}</div>
    </div>
  );

  // Mobil: satırın altında açılan iç içe liste
  const inline = (key: Exclude<Sub, null>, children: React.ReactNode) => (
    <div
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-300 ease-smooth sm:hidden",
        sub === key ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
      )}
    >
      <div className="overflow-hidden" inert={sub !== key}>
        <div className="ml-2 border-l border-line pl-1 pt-0.5">{children}</div>
      </div>
    </div>
  );

  const subRow = (key: Exclude<Sub, null>, label: string, value?: string, disabled?: boolean) => {
    const isOpen = sub === key;
    return (
      <button
        onClick={() => setSub((s) => (s === key ? null : key))}
        onMouseEnter={() => hoverSub(key)}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className={cn(
          "flex w-full items-center justify-between gap-4 rounded-xl px-3 py-2 text-left text-sm transition-colors duration-150 hover:bg-hover disabled:pointer-events-none disabled:opacity-40",
          isOpen && "bg-hover",
        )}
      >
        <span>{label}</span>
        <span className="flex items-center gap-1 text-muted">
          {value}
          <ChevronRight
            size={15}
            className={cn("transition-transform duration-300 ease-smooth", isOpen && "rotate-90 sm:rotate-0")}
          />
        </span>
      </button>
    );
  };

  return (
    <Popover
      open={open}
      onClose={close}
      align="right"
      className="w-64"
      trigger={
        <button
          onClick={() => {
            setOpen((o) => !o);
            setSub(null);
          }}
          aria-haspopup="menu"
          aria-expanded={open}
          className={cn(
            "inline-flex h-9 max-w-[190px] items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors duration-150 hover:bg-hover sm:max-w-none",
            open && "bg-hover",
          )}
        >
          <span className="truncate">{prettyName(selected)}</span>
          {!selectedImage && <span className="text-muted">{effortLabel}</span>}
          <ChevronDown
            size={14}
            className={cn("shrink-0 text-muted transition-transform duration-300 ease-smooth", open && "rotate-180")}
          />
        </button>
      }
    >
      <div onMouseLeave={leaveSub}>
        <div onMouseEnter={() => hoverSub(null)}>{primary.map(modelRow)}</div>

        <div onMouseEnter={() => hoverSub(null)} className="mx-2 my-1 h-px bg-line" />

        <div className="relative">
          {subRow("effort", "Çaba", effortLabel, selectedImage)}
          {!selectedImage && flyout(sub === "effort", effortList, "w-72")}
          {!selectedImage && inline("effort", effortList)}
        </div>

        {more.length > 0 && (
          <>
            <div onMouseEnter={() => hoverSub(null)} className="mx-2 my-1 h-px bg-line" />
            <div className="relative">
              {subRow("more", "Diğer modeller")}
              {flyout(sub === "more", moreList, "w-56")}
              {inline("more", moreList)}
            </div>
          </>
        )}
      </div>
    </Popover>
  );
}
