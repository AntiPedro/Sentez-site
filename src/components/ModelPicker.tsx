import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ApiModel, Effort } from "../types";
import { isImageModel, modelFamily, prettyName } from "../lib/models";
import { Popover } from "./Popover";
import { EffortKnob } from "./EffortKnob";
import { ModelDrum, type DrumItem } from "./ModelDrum";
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

const FAMILY_ORDER = ["snap", "wave", "flow", "foto", "other"] as const;
const FAMILY_LABEL: Record<string, string> = { snap: "Snap", wave: "Wave", flow: "Flow", foto: "Foto", other: "Diğer" };

/** Her modele kısa bir sıfat ve açıklama. */
const INFO: Record<string, [string, string]> = {
  "snap-1": ["Anlık", "Basit işler için neredeyse anında yanıt"],
  "wave-1": ["Akıcı", "Doğal, akıcı yazı ve sohbet"],
  "wave-2": ["Yaratıcı", "Fikir, taslak ve hikâye yazımı"],
  "flow-1": ["Hızlı", "En düşük maliyetle hızlı yanıtlar"],
  "flow-2": ["Seri", "Daha fazla ayrıntıyla çevik yanıtlar"],
  "flow-3": ["Dengeli", "Çoğu iş için günlük varsayılan"],
  "foto-1": ["Görsel", "Metinden görsel oluşturur"],
};

const infoFor = (id: string): [string, string] => {
  const key = id.replace(/^sentez-/, "").replace(/^fotosentez/, "foto");
  return INFO[key] ?? ["", ""];
};

const num = (id: string) => Number(/(\d+)(?!.*\d)/.exec(id)?.[1] ?? 0);

export function ModelPicker({ models, selected, onSelect, effort, onEffort }: Props) {
  const [open, setOpen] = useState(false);

  const selectedImage = isImageModel(models.find((m) => m.id === selected));
  const effortLabel = EFFORTS.find((e) => e.value === effort)?.label;

  // Aileye göre gruplanmış modeller (Snap / Wave / Flow / Foto)
  const series = useMemo(() => {
    const map = new Map<string, ApiModel[]>();
    for (const m of models) {
      const f = modelFamily(m.id);
      map.set(f, [...(map.get(f) ?? []), m]);
    }
    return FAMILY_ORDER.filter((f) => map.has(f)).map((f) => ({
      id: f as string,
      label: FAMILY_LABEL[f],
      models: map.get(f)!.sort((a, b) => num(a.id) - num(b.id) || a.id.localeCompare(b.id)),
    }));
  }, [models]);

  const currentSeries = series.find((s) => s.models.some((m) => m.id === selected)) ?? series[0];
  const list = currentSeries?.models ?? [];
  const index = Math.max(0, list.findIndex((m) => m.id === selected));

  const items: DrumItem[] = list.map((m) => {
    const [sub] = infoFor(m.id);
    return { key: m.id, label: prettyName(m.id), sub };
  });

  const switchSeries = (id: string) => {
    if (id === currentSeries?.id) return;
    const next = series.find((s) => s.id === id);
    if (!next) return;
    const def = next.models[Math.ceil((next.models.length - 1) / 2)];
    if (def) onSelect(def.id);
  };

  const current = list[index];
  const desc = current ? infoFor(current.id)[1] : "";

  return (
    <Popover
      open={open}
      onClose={() => setOpen(false)}
      align="right"
      className="w-[19.5rem] max-w-[calc(100vw-2rem)] rounded-2xl !p-3"
      bouncy
      trigger={
        <button
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(
            "inline-flex h-9 max-w-[190px] items-center gap-1.5 rounded-full border border-line bg-bg px-3.5 text-[13px] font-medium transition duration-150 hover:bg-hover active:scale-95 sm:max-w-none",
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
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-semibold">Model</span>
        <div role="radiogroup" aria-label="Model serisi" className="inline-flex rounded-[9px] bg-surface p-0.5">
          {series.map((s) => (
            <button
              key={s.id}
              role="radio"
              aria-checked={s.id === currentSeries?.id}
              onClick={() => switchSeries(s.id)}
              className={cn(
                "rounded-[7px] px-2.5 py-1 text-xs transition-colors",
                s.id === currentSeries?.id ? "bg-bg font-medium text-fg shadow-sm ring-1 ring-line" : "text-muted hover:text-fg",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {items.length > 0 && (
        <ModelDrum
          key={currentSeries?.id}
          items={items}
          index={index}
          active={open}
          onChange={(i) => list[i] && onSelect(list[i].id)}
        />
      )}

      <div className="mt-3 flex items-baseline justify-between gap-3">
        <b className="whitespace-nowrap text-sm font-semibold">{prettyName(selected)}</b>
        <span className="text-right text-xs text-muted">{desc}</span>
      </div>
      <p className="mt-2 text-xs text-muted">Sürükle, fırlat, kaydır ya da ok tuşlarını kullan.</p>

      {!selectedImage && (
        <>
          <div className="my-3 h-px bg-line" />
          <div className="mb-1 text-sm font-semibold">Çaba</div>
          <EffortKnob value={effort} onChange={onEffort} />
        </>
      )}
    </Popover>
  );
}
