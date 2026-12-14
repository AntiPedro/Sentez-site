import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ApiModel, Effort } from "../types";
import { isImageModel, modelFamily, prettyName } from "../lib/models";
import { Popover } from "./Popover";
import { EffortKnob } from "./EffortKnob";
import { ViewfinderDrum } from "./ViewfinderDrum";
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

type Family = ReturnType<typeof modelFamily>;

const SERIES: { key: Family; label: string; def: number }[] = [
  { key: "snap", label: "Snap", def: 1 },
  { key: "wave", label: "Wave", def: 1 },
  { key: "flow", label: "Flow", def: 2 },
  { key: "foto", label: "Foto", def: 0 },
  { key: "other", label: "Diğer", def: 0 },
];

const INFO: Record<string, { d: string; t: string }> = {
  "sentez-snap-1": { d: "Anlık", t: "Basit istekler için neredeyse anında yanıt" },
  "sentez-snap-2": { d: "Hafif", t: "Hızlı ve hafif, sohbet için ideal" },
  "sentez-snap-3": { d: "Artı", t: "Hâlâ hızlı, daha keskin yanıtlar" },
  "sentez-wave-1": { d: "Akıcı", t: "Doğal, akıcı yazı ve sohbet" },
  "sentez-wave-2": { d: "Yaratıcı", t: "Fikirler, taslaklar ve hikâyeler" },
  "sentez-wave-3": { d: "Zengin", t: "Ayrıntılı, etkileyici uzun metinler" },
  "sentez-wave-4": { d: "Stüdyo", t: "En yüksek kalitede özenli yazı" },
  "sentez-flow-1": { d: "Hızlı", t: "En düşük maliyetle çabuk yanıtlar" },
  "sentez-flow-2": { d: "Çevik", t: "Daha fazla nüansla seri yanıtlar" },
  "sentez-flow-3": { d: "Dengeli", t: "Çoğu iş için günlük varsayılan" },
  "sentez-flow-4": { d: "Derin", t: "Uzun akıl yürütme ve özenli yazı" },
  "sentez-flow-5": { d: "Uzman", t: "Zor problemler ve karmaşık kod" },
  "sentez-flow-6": { d: "Maks", t: "En yetenekli, en yavaş yanıtlayan" },
  "fotosentez-1": { d: "Görsel", t: "Anlattığın görseli üretir" },
};

const natural = (a: ApiModel, b: ApiModel) => a.id.localeCompare(b.id, "en", { numeric: true });

export function ModelPicker({ models, selected, onSelect, effort, onEffort }: Props) {
  const [open, setOpen] = useState(false);

  const selectedImage = isImageModel(models.find((m) => m.id === selected));
  const effortLabel = EFFORTS.find((e) => e.value === effort)?.label;

  // Serilere göre grupla (Snap · Wave · Flow · Foto), sıralı
  const groups = useMemo(() => {
    const out = SERIES.map((s) => ({
      ...s,
      models: models.filter((m) => (isImageModel(m) ? "foto" : modelFamily(m.id)) === s.key).sort(natural),
    })).filter((g) => g.models.length > 0);
    return out;
  }, [models]);

  const group = groups.find((g) => g.models.some((m) => m.id === selected)) ?? groups[0];
  const items = useMemo(
    () => (group?.models ?? []).map((m) => ({ id: m.id, label: prettyName(m.id), sub: INFO[m.id]?.d })),
    [group],
  );

  const switchSeries = (key: Family) => {
    const g = groups.find((x) => x.key === key);
    if (!g || g.key === group?.key) return;
    onSelect(g.models[Math.min(g.def, g.models.length - 1)].id);
  };

  const info = INFO[selected];

  return (
    <Popover
      open={open}
      onClose={() => setOpen(false)}
      align="right"
      className="w-[19rem] max-w-[calc(100vw-1.5rem)] rounded-2xl p-3"
      bouncy
      trigger={
        <button
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(
            "inline-flex h-9 max-w-[190px] items-center gap-1.5 rounded-full border border-line bg-bg px-3.5 active:scale-95 text-[13px] font-medium transition duration-150 hover:bg-hover sm:max-w-none",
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
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">Model</span>
        {groups.length > 1 && (
          <div role="radiogroup" aria-label="Model serisi" className="inline-flex rounded-[9px] bg-surface p-0.5">
            {groups.map((g) => (
              <button
                key={g.key}
                role="radio"
                aria-checked={g.key === group?.key}
                onClick={() => switchSeries(g.key)}
                className={cn(
                  "rounded-[7px] px-2.5 py-1 text-xs transition-colors duration-200",
                  g.key === group?.key ? "bg-bg font-medium text-fg shadow-sm ring-1 ring-line" : "text-muted hover:text-fg",
                )}
              >
                {g.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {group && <ViewfinderDrum key={group.key} items={items} value={selected} onChange={onSelect} />}

      <div className="mt-3 flex items-baseline justify-between gap-3" aria-live="polite">
        <b className="whitespace-nowrap text-sm font-semibold">{prettyName(selected)}</b>
        <span className="text-right text-xs text-muted">{info?.t ?? ""}</span>
      </div>
      <p className="mt-1.5 text-[11px] text-muted">Sürükle, fırlat, kaydır ya da ok tuşlarını kullan.</p>

      {!selectedImage && (
        <>
          <div className="-mx-3 my-3 h-px bg-line" />
          <div className="px-0.5 text-sm font-semibold">Çaba</div>
          <EffortKnob value={effort} onChange={onEffort} />
        </>
      )}
    </Popover>
  );
}
