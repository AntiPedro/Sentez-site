import { useState } from "react";
import { Check, Download, Monitor, Moon, SlidersHorizontal, Palette, Database, Sun, Trash2, X } from "lucide-react";
import type { Conversation, Settings, ThemeMode } from "../types";
import { API_BASE } from "../lib/models";
import { downloadFile } from "../lib/utils";
import { Modal } from "./Modal";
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

type Tab = "general" | "appearance" | "data";

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "general", label: "Genel", icon: <SlidersHorizontal size={15} /> },
  { id: "appearance", label: "Görünüm", icon: <Palette size={15} /> },
  { id: "data", label: "Veriler", icon: <Database size={15} /> },
];

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div
      className="relative grid rounded-full bg-bg p-0.5 ring-1 ring-line"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0.5 left-0.5 rounded-full bg-ink transition-transform duration-300 ease-smooth"
        style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${idx * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "relative z-10 rounded-full px-3.5 py-1.5 text-sm transition-colors duration-300",
            value === o.value ? "font-medium text-ink-fg" : "text-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="divide-y divide-line rounded-2xl bg-surface px-4">{children}</div>;
}

function Row({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        {desc && <div className="mt-0.5 text-xs leading-5 text-muted">{desc}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-7 w-12 rounded-full ring-1 ring-line transition-colors duration-300",
        checked ? "bg-ink ring-transparent" : "bg-bg",
      )}
    >
      <span
        className={cn(
          "absolute left-1 top-1 h-5 w-5 rounded-full shadow transition-transform duration-300 ease-smooth",
          checked ? "translate-x-5 bg-ink-fg" : "translate-x-0 bg-muted",
        )}
      />
    </button>
  );
}

function ThemeCard({
  mode,
  label,
  active,
  onClick,
}: {
  mode: ThemeMode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  const Preview = ({ dark }: { dark: boolean }) => (
    <div
      className={cn("flex h-full w-full flex-col gap-1.5 p-2.5", dark ? "bg-[#212121]" : "bg-white")}
    >
      <div className={cn("h-1.5 w-8 rounded-full", dark ? "bg-[#f2f2f2]" : "bg-[#0d0d0d]")} />
      <div className={cn("h-1.5 w-12 rounded-full", dark ? "bg-[#3d3d3d]" : "bg-[#e5e5e5]")} />
      <div className="flex-1" />
      <div className={cn("h-3.5 w-full rounded-full", dark ? "bg-[#2c2c2c]" : "bg-[#f4f4f4]")} />
    </div>
  );
  return (
    <button onClick={onClick} className="group flex flex-col items-center gap-2 text-sm">
      <span
        className={cn(
          "relative block h-20 w-full overflow-hidden rounded-2xl ring-2 transition-all duration-300 ease-smooth",
          active ? "ring-fg" : "ring-line group-hover:ring-muted",
        )}
      >
        {mode === "system" ? (
          <span className="flex h-full w-full">
            <span className="block h-full w-1/2 overflow-hidden">
              <span className="block h-full w-[200%]">
                <Preview dark={false} />
              </span>
            </span>
            <span className="block h-full w-1/2 overflow-hidden">
              <span className="-ml-[100%] block h-full w-[200%]">
                <Preview dark />
              </span>
            </span>
          </span>
        ) : (
          <Preview dark={mode === "dark"} />
        )}
        <span
          className={cn(
            "absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-ink-fg transition-all duration-300 ease-smooth",
            active ? "scale-100 opacity-100" : "scale-50 opacity-0",
          )}
        >
          <Check size={12} />
        </span>
      </span>
      <span className={cn("transition-colors", active ? "font-medium" : "text-muted")}>{label}</span>
    </button>
  );
}

export function SettingsModal(props: Props) {
  return (
    <Modal onClose={props.onClose} className="flex max-h-[88vh] max-w-xl flex-col">
      {(close) => <SettingsBody {...props} onClose={close} />}
    </Modal>
  );
}

function SettingsBody({ settings, onChange, convs, modelCount, modelStatus, onClearAll, onClose }: Props) {
  const [tab, setTab] = useState<Tab>("general");
  const [confirmClear, setConfirmClear] = useState(false);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });

  const exportChats = () => {
    const blob = new Blob([JSON.stringify(convs, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    downloadFile("sentez-sohbetler.json", url);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const themes: { mode: ThemeMode; label: string }[] = [
    { mode: "light", label: "Açık" },
    { mode: "dark", label: "Koyu" },
    { mode: "system", label: "Sistem" },
  ];

  return (
    <>
      <div className="flex items-center justify-between px-6 pb-3 pt-5">
        <h2 className="text-lg font-semibold tracking-tight">Ayarlar</h2>
        <button
          onClick={onClose}
          aria-label="Kapat"
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-hover hover:text-fg"
        >
          <X size={17} />
        </button>
      </div>

      <div className="px-6 pb-4">
        <div className="relative grid grid-cols-3 rounded-full bg-surface p-1">
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 w-[calc((100%-8px)/3)] rounded-full bg-ink transition-transform duration-300 ease-smooth"
            style={{ transform: `translateX(${TABS.findIndex((t) => t.id === tab) * 100}%)` }}
          />
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "relative z-10 flex items-center justify-center gap-1.5 rounded-full py-1.5 text-sm transition-colors duration-300",
                tab === t.id ? "font-medium text-ink-fg" : "text-muted hover:text-fg",
              )}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-[300px] overflow-y-auto px-6 pb-6">
        <div key={tab} className="animate-fade-up space-y-3 [animation-duration:0.4s]">
          {tab === "general" && (
            <Card>
              <Row title="Adın" desc="Karşılama ve yanıtlarda kullanılır.">
                <input
                  value={settings.userName}
                  onChange={(e) => set("userName", e.target.value.slice(0, 24))}
                  placeholder="Adını yaz"
                  className="w-full rounded-full bg-bg px-4 py-2 text-sm outline-none ring-1 ring-line transition focus:ring-fg/40 sm:w-44"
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
                <Switch checked={settings.reasoningOpen} onChange={(v) => set("reasoningOpen", v)} />
              </Row>
            </Card>
          )}

          {tab === "appearance" && (
            <>
              <div className="grid grid-cols-3 gap-3">
                {themes.map((t) => (
                  <ThemeCard
                    key={t.mode}
                    mode={t.mode}
                    label={t.label}
                    active={settings.theme === t.mode}
                    onClick={() => set("theme", t.mode)}
                  />
                ))}
              </div>
              <p className="flex items-center gap-2 px-1 pt-2 text-xs text-muted">
                {settings.theme === "dark" ? <Moon size={13} /> : settings.theme === "light" ? <Sun size={13} /> : <Monitor size={13} />}
                {settings.theme === "system" ? "Cihazının temasını otomatik takip eder." : "Siyah-beyaz, sade bir görünüm."}
              </p>
            </>
          )}

          {tab === "data" && (
            <Card>
              <Row title="API" desc={API_BASE.replace("https://", "")}>
                <span className="inline-flex items-center gap-2 rounded-full bg-bg px-3 py-1.5 text-xs ring-1 ring-line">
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      modelStatus === "ok" && "bg-ink",
                      modelStatus === "error" && "ring-1 ring-muted",
                      modelStatus === "loading" && "animate-pulse bg-muted",
                    )}
                  />
                  {modelStatus === "ok" ? `${modelCount} model` : modelStatus === "error" ? "Bağlanamadı" : "Bağlanıyor…"}
                </span>
              </Row>
              <Row title="Sohbetler" desc={`${convs.length} sohbet bu cihazda saklanıyor.`}>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={exportChats}
                    disabled={convs.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-full bg-bg px-4 py-2 text-sm ring-1 ring-line transition-colors hover:bg-hover disabled:opacity-40 disabled:hover:bg-bg"
                  >
                    <Download size={14} /> Dışa aktar
                  </button>
                  {confirmClear ? (
                    <button
                      onClick={() => {
                        onClearAll();
                        setConfirmClear(false);
                      }}
                      onBlur={() => setConfirmClear(false)}
                      autoFocus
                      className="animate-pop inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm text-ink-fg transition hover:opacity-85"
                    >
                      <Trash2 size={14} /> Emin misin?
                    </button>
                  ) : (
                    <button
                      onClick={() => setConfirmClear(true)}
                      disabled={convs.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-full bg-bg px-4 py-2 text-sm ring-1 ring-line transition-colors hover:bg-hover disabled:opacity-40 disabled:hover:bg-bg"
                    >
                      <Trash2 size={14} /> Tümünü sil
                    </button>
                  )}
                </div>
              </Row>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
