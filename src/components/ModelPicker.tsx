import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { ApiModel, Effort } from "../types";
import { isImageModel, prettyName } from "../lib/models";
import { Popover } from "./Popover";
import { cn } from "../utils/cn";

export const EFFORTS: { value: Effort; label: string }[] = [
  { value: "low", label: "Düşük" },
  { value: "medium", label: "Orta" },
  { value: "high", label: "Yüksek" },
];

type Props = {
  models: ApiModel[];
  selected: string;
  onSelect: (id: string) => void;
  effort: Effort;
  onEffort: (e: Effort) => void;
};

export function ModelPicker({ models, selected, onSelect, effort, onEffort }: Props) {
  const [open, setOpen] = useState(false);
  const selectedImage = isImageModel(models.find((m) => m.id === selected));
  const effortLabel = EFFORTS.find((e) => e.value === effort)?.label;

  const text = models.filter((m) => !isImageModel(m));
  const images = models.filter((m) => isImageModel(m));

  const row = (m: ApiModel) => {
    const active = selected === m.id;
    return (
      <button
        key={m.id}
        onClick={() => {
          onSelect(m.id);
          setOpen(false);
        }}
        className={cn(
          "flex w-full items-center justify-between gap-6 rounded-xl px-3 py-2 text-left text-sm transition-colors duration-150 hover:bg-hover",
          active && "bg-surface font-medium",
        )}
      >
        {prettyName(m.id)}
        <Check
          size={15}
          className={cn("transition-all duration-200", active ? "scale-100 opacity-100" : "scale-50 opacity-0")}
        />
      </button>
    );
  };

  return (
    <Popover
      open={open}
      onClose={() => setOpen(false)}
      align="right"
      className="w-56"
      trigger={
        <button
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="listbox"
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
      <div className="max-h-[50vh] overflow-y-auto">
        {text.map(row)}
        {images.length > 0 && <div className="mx-2 my-1 h-px bg-line" />}
        {images.map(row)}
      </div>

      <div className="mx-2 my-1 h-px bg-line" />
      <div className={cn("px-3 pb-2 pt-1.5 transition-opacity", selectedImage && "pointer-events-none opacity-40")}>
        <div className="mb-1.5 text-xs text-muted">Çaba</div>
        <div className="relative grid grid-cols-3 rounded-full bg-surface p-0.5">
          <span
            aria-hidden
            className="absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-full bg-ink transition-transform duration-300 ease-smooth"
            style={{ transform: `translateX(${EFFORTS.findIndex((e) => e.value === effort) * 100}%)` }}
          />
          {EFFORTS.map((e) => (
            <button
              key={e.value}
              onClick={() => onEffort(e.value)}
              className={cn(
                "relative z-10 rounded-full py-1 text-xs font-medium transition-colors duration-300",
                effort === e.value ? "text-ink-fg" : "text-muted hover:text-fg",
              )}
            >
              {e.label}
            </button>
          ))}
        </div>
      </div>
    </Popover>
  );
}
