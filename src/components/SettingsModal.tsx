import { useEffect, useState } from "react";
import { Download, Monitor, Moon, Sun, Trash2, X } from "lucide-react";
import type { Conversation, Settings } from "../types";
import { API_BASE } from "../lib/models";
import { downloadFile } from "../lib/utils";
import { cn } from "../utils/cn";

type Props = {
  settings: Settings;
  onChange: (s: Settings) => void;
  convs: Conversation[];
  modelCount: number;
  modelStatus: "loading" | "ok" | "error";
  onClearAll: () => void;
  onClose: () => void;
};

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex rounded-full bg-surface p-1">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition",
            value === o.value ? "bg-bg font-medium shadow-sm ring-1 ring-line" : "text-muted hover:text-fg",
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        {desc && <div className="mt-0.5 text-xs text-muted">{desc}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function SettingsModal({ settings, onChange, convs, modelCount, modelStatus, onClearAll, onClose }: Props) {
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });

  const exportChats = () => {
    const blob = new Blob([JSON.stringify(convs, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    downloadFile("sentez-sohbetler.json", url);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="animate-pop flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-[28px] border border-line bg-bg shadow-2xl"
      >
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <h2 className="text-lg font-semibold tracking-tight">Ayarlar</h2>
          <button onClick={onClose} aria-label="Kapat" className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-fg">
            <X size={17} />
          </button>
        </div>

        <div className="divide-y divide-line overflow-y-auto px-6 pb-4">
          <Row title="Tema" desc="Açık, yumuşak koyu ya da sistemi takip et.">
            <Segmented
              value={settings.theme}
              onChange={(v) => set("theme", v)}
              options={[
                { value: "light", label: "Açık", icon: <Sun size={14} /> },
                { value: "dark", label: "Koyu", icon: <Moon size={14} /> },
                { value: "system", label: "Sistem", icon: <Monitor size={14} /> },
              ]}
            />
          </Row>

          <Row title="Adın" desc="Karşılama ve yanıtlarda kullanılır.">
            <input
              value={settings.userName}
              onChange={(e) => set("userName", e.target.value.slice(0, 24))}
              placeholder="Adını yaz"
              className="w-full rounded-full bg-surface px-4 py-2 text-sm outline-none ring-1 ring-transparent transition focus:ring-fg/30 sm:w-48"
            />
          </Row>

          <Row title="Yanıt hızı" desc="Demo yanıtlarının akış hızı.">
            <Segmented
              value={settings.speed}
              onChange={(v) => set("speed", v)}
              options={[
                { value: "slow", label: "Yavaş" },
                { value: "normal", label: "Normal" },
                { value: "fast", label: "Hızlı" },
              ]}
            />
          </Row>

          <Row title="Muhakemeyi açık göster" desc="Düşünme adımları varsayılan olarak açık gelsin.">
            <button
              role="switch"
              aria-checked={settings.reasoningOpen}
              onClick={() => set("reasoningOpen", !settings.reasoningOpen)}
              className={cn(
                "relative h-7 w-12 rounded-full transition",
                settings.reasoningOpen ? "bg-ink" : "bg-hover",
              )}
            >
              <span
                className={cn(
                  "absolute top-1 h-5 w-5 rounded-full transition-all",
                  settings.reasoningOpen ? "left-6 bg-ink-fg" : "left-1 bg-bg shadow",
                )}
              />
            </button>
          </Row>

          <Row title="API" desc={API_BASE}>
            <span className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-xs">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  modelStatus === "ok" ? "bg-emerald-500" : modelStatus === "error" ? "bg-red-500" : "animate-pulse bg-amber-400",
                )}
              />
              {modelStatus === "ok" ? `${modelCount} model` : modelStatus === "error" ? "Bağlanamadı" : "Bağlanıyor…"}
            </span>
          </Row>

          <Row title="Veriler" desc={`${convs.length} sohbet bu cihazda saklanıyor.`}>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={exportChats}
                disabled={convs.length === 0}
                className="inline-flex items-center gap-1.5 rounded-full bg-surface px-4 py-2 text-sm transition hover:bg-hover disabled:opacity-40"
              >
                <Download size={14} /> Dışa aktar
              </button>
              {confirmClear ? (
                <button
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm text-ink-fg transition hover:opacity-85"
                >
                  <Trash2 size={14} /> Emin misin?
                </button>
              ) : (
                <button
                  onClick={() => setConfirmClear(true)}
                  disabled={convs.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface px-4 py-2 text-sm transition hover:bg-hover disabled:opacity-40"
                >
                  <Trash2 size={14} /> Tümünü sil
                </button>
              )}
            </div>
          </Row>
        </div>
      </div>
    </div>
  );
}
