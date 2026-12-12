import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Keyboard,
  Loader2,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Trash2,
  User,
  X,
} from "lucide-react";
import type { Conversation, Settings, ThemeMode } from "../types";
import { API_BASE, keySource, resolveApiKey, testApiKey } from "../lib/api";
import { ERRORS } from "../lib/errors";
import { isImageModel, prettyName } from "../lib/models";
import { copyText, downloadFile, formatSize } from "../lib/utils";
import type { ApiModel } from "../types";
import { Modal } from "./Modal";
import { Logo } from "./Sidebar";
import { cn } from "../utils/cn";

export type SettingsTab = "general" | "appearance" | "instructions" | "api" | "data" | "about";

type Props = {
  settings: Settings;
  onChange: (s: Settings) => void;
  convs: Conversation[];
  models: ApiModel[];
  modelStatus: "loading" | "ok" | "error";
  onRefreshModels: () => void;
  onClearAll: () => void;
  onClose: () => void;
  initialTab?: SettingsTab;
};

const TABS: { id: SettingsTab; label: string; icon: typeof User; keywords: string }[] = [
  { id: "general", label: "Genel", icon: User, keywords: "profil ad isim enter gönder muhakeme düşünme karşılama" },
  { id: "appearance", label: "Görünüm", icon: Palette, keywords: "tema koyu açık sistem yazı boyutu font" },
  { id: "instructions", label: "Talimatlar", icon: Sparkles, keywords: "özel talimat sistem prompt kişiselleştirme hız yanıt demo" },
  { id: "api", label: "API", icon: KeyRound, keywords: "anahtar key bağlantı model endpoint sentez token" },
  { id: "data", label: "Veriler", icon: Database, keywords: "sohbet dışa aktar sil temizle depolama gizlilik" },
  { id: "about", label: "Kısayollar ve hakkında", icon: Keyboard, keywords: "kısayol klavye ctrl hakkında sürüm github" },
];

/* ─────────────── Küçük yapı taşları ─────────────── */

function Section({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="mb-8 last:mb-0">
      <div className="mb-1">
        <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
        {desc && <p className="mt-0.5 text-[13px] leading-5 text-muted">{desc}</p>}
      </div>
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}

function Row({
  title,
  desc,
  children,
  stack,
}: {
  title: string;
  desc?: React.ReactNode;
  children?: React.ReactNode;
  stack?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex gap-3 py-4",
        stack ? "flex-col" : "flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-8",
      )}
    >
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        {desc && <div className="mt-0.5 text-[13px] leading-5 text-muted">{desc}</div>}
      </div>
      {children !== undefined && <div className={cn(!stack && "shrink-0")}>{children}</div>}
    </div>
  );
}

const inputCls =
  "w-full rounded-xl bg-surface px-3.5 py-2.5 text-sm outline-none ring-1 ring-line transition placeholder:text-muted/70 focus:ring-2 focus:ring-fg/30";

const btnCls =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-surface px-3.5 py-2 text-sm ring-1 ring-line transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface";

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-[26px] w-[46px] rounded-full transition-colors duration-300",
        checked ? "bg-ink" : "bg-hover ring-1 ring-inset ring-line",
      )}
    >
      <span
        className={cn(
          "absolute left-[3px] top-[3px] h-5 w-5 rounded-full shadow-sm transition-transform duration-300 ease-smooth",
          checked ? "translate-x-5 bg-ink-fg" : "translate-x-0 bg-muted",
        )}
      />
    </button>
  );
}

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
      className="relative grid rounded-xl bg-surface p-[3px] ring-1 ring-line"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute inset-y-[3px] left-[3px] rounded-[9px] bg-ink shadow-sm transition-transform duration-300 ease-smooth"
        style={{ width: `calc((100% - 6px) / ${options.length})`, transform: `translateX(${idx * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "relative z-10 rounded-[9px] px-3.5 py-1.5 text-[13px] transition-colors duration-300",
            value === o.value ? "font-medium text-ink-fg" : "text-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ThemeCard({ mode, label, active, onClick }: { mode: ThemeMode; label: string; active: boolean; onClick: () => void }) {
  const Preview = ({ dark }: { dark: boolean }) => (
    <div className={cn("flex h-full w-full gap-1.5 p-2", dark ? "bg-[#212121]" : "bg-white")}>
      <div className={cn("flex w-1/4 flex-col gap-1 rounded-md p-1.5", dark ? "bg-[#181818]" : "bg-[#f4f4f4]")}>
        <div className={cn("h-1 w-full rounded-full", dark ? "bg-[#3d3d3d]" : "bg-[#d9d9d9]")} />
        <div className={cn("h-1 w-2/3 rounded-full", dark ? "bg-[#3d3d3d]" : "bg-[#d9d9d9]")} />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 pt-1">
        <div className={cn("h-1.5 w-2/3 rounded-full", dark ? "bg-[#f2f2f2]" : "bg-[#0d0d0d]")} />
        <div className={cn("h-1.5 w-full rounded-full", dark ? "bg-[#3d3d3d]" : "bg-[#e5e5e5]")} />
        <div className="flex-1" />
        <div className={cn("h-4 w-full rounded-full", dark ? "bg-[#2c2c2c]" : "bg-[#f1f1f1]")} />
      </div>
    </div>
  );
  return (
    <button onClick={onClick} className="group flex flex-col items-stretch gap-2 text-sm">
      <span
        className={cn(
          "relative block h-[88px] w-full overflow-hidden rounded-2xl ring-2 transition-all duration-300 ease-smooth",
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
      <span className={cn("text-center text-[13px] transition-colors", active ? "font-medium" : "text-muted")}>{label}</span>
    </button>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex min-w-[24px] items-center justify-center rounded-md bg-surface px-1.5 py-0.5 font-mono text-[11px] ring-1 ring-line">
      {children}
    </kbd>
  );
}

function StatusPill({ tone, children }: { tone: "ok" | "warn" | "off" | "load"; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-xs ring-1 ring-line">
      <span
        className={cn(
          "h-2 w-2 rounded-full",
          tone === "ok" && "bg-emerald-500",
          tone === "warn" && "bg-amber-500",
          tone === "off" && "bg-muted/60",
          tone === "load" && "animate-pulse bg-muted",
        )}
      />
      {children}
    </span>
  );
}

/* ─────────────── Pencere ─────────────── */

export function SettingsModal(props: Props) {
  return (
    <Modal
      onClose={props.onClose}
      className="flex h-[min(680px,92vh)] max-w-[880px] flex-col rounded-[24px] max-sm:h-[94vh] max-sm:rounded-[20px]"
    >
      {(close) => <SettingsBody {...props} onClose={close} />}
    </Modal>
  );
}

function SettingsBody({ settings, onChange, convs, models, modelStatus, onRefreshModels, onClearAll, onClose, initialTab }: Props) {
  const [tab, setTab] = useState<SettingsTab>(initialTab ?? "general");
  const [query, setQuery] = useState("");
  const contentRef = useRef<HTMLDivElement>(null);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });

  const visibleTabs = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr");
    if (!q) return TABS;
    return TABS.filter((t) => `${t.label} ${t.keywords}`.toLocaleLowerCase("tr").includes(q));
  }, [query]);

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  const current = TABS.find((t) => t.id === tab)!;

  return (
    <>
      <div className="flex shrink-0 items-center justify-between border-b border-line px-6 py-4">
        <h2 className="text-[17px] font-semibold tracking-tight">Ayarlar</h2>
        <button
          onClick={onClose}
          aria-label="Kapat"
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-hover hover:text-fg"
        >
          <X size={18} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 max-md:flex-col">
        {/* Sol menü (mobilde yatay şerit) */}
        <nav className="shrink-0 border-line md:w-[236px] md:border-r md:p-3 max-md:border-b max-md:px-3 max-md:py-2.5">
          <div className="relative mb-2 max-md:hidden">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ara"
              aria-label="Ayarlarda ara"
              className="w-full rounded-xl bg-surface py-2 pl-9 pr-3 text-sm outline-none ring-1 ring-line transition placeholder:text-muted focus:ring-2 focus:ring-fg/30"
            />
          </div>
          <ul className="flex gap-1 max-md:overflow-x-auto md:flex-col [&::-webkit-scrollbar]:hidden">
            {visibleTabs.map((t) => {
              const Icon = t.icon;
              const active = t.id === tab;
              return (
                <li key={t.id} className="max-md:shrink-0">
                  <button
                    onClick={() => setTab(t.id)}
                    className={cn(
                      "flex w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm transition-colors duration-200",
                      active ? "bg-surface font-medium ring-1 ring-line" : "text-muted hover:bg-surface/70 hover:text-fg",
                    )}
                  >
                    <Icon size={16} className="shrink-0" />
                    {t.label}
                  </button>
                </li>
              );
            })}
            {visibleTabs.length === 0 && <li className="px-3 py-2 text-sm text-muted">Sonuç yok</li>}
          </ul>
        </nav>

        {/* İçerik */}
        <div ref={contentRef} className="min-w-0 flex-1 overflow-y-auto px-6 py-6 md:px-9">
          <div key={tab} className="animate-fade-up [animation-duration:0.35s]">
            <h2 className="mb-6 text-xl font-semibold tracking-tight">{current.label}</h2>
            {tab === "general" && <GeneralTab settings={settings} set={set} />}
            {tab === "appearance" && <AppearanceTab settings={settings} set={set} />}
            {tab === "instructions" && <InstructionsTab settings={settings} set={set} />}
            {tab === "api" && (
              <ApiTab settings={settings} set={set} models={models} status={modelStatus} onRefresh={onRefreshModels} />
            )}
            {tab === "data" && <DataTab convs={convs} onClearAll={onClearAll} />}
            {tab === "about" && <AboutTab />}
          </div>
        </div>
      </div>
    </>
  );
}

type SetFn = <K extends keyof Settings>(k: K, v: Settings[K]) => void;

/* ─────────────── Sekmeler ─────────────── */

function GeneralTab({ settings, set }: { settings: Settings; set: SetFn }) {
  const name = settings.userName.trim();
  return (
    <>
      <Section title="Profil">
        <div className="flex items-center gap-4 py-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ink text-xl font-semibold text-ink-fg">
            {name ? name.charAt(0).toLocaleUpperCase("tr") : <User size={22} />}
          </div>
          <div className="min-w-0">
            <div className="truncate text-[15px] font-medium">{name || "Misafir"}</div>
            <div className="text-[13px] text-muted">Verilerin bu cihazda saklanır.</div>
          </div>
        </div>
        <Row title="Sentez sana nasıl hitap etsin?" desc="Karşılama ekranında ve yanıtlarda kullanılır.">
          <input
            value={settings.userName}
            onChange={(e) => set("userName", e.target.value.slice(0, 24))}
            placeholder="Adın"
            className={cn(inputCls, "sm:w-52")}
          />
        </Row>
      </Section>

      <Section title="Sohbet">
        <Row title="Enter ile gönder" desc={settings.enterToSend ? "Alt satır için Shift + Enter kullan." : "Göndermek için Ctrl/Cmd + Enter kullan."}>
          <Switch label="Enter ile gönder" checked={settings.enterToSend} onChange={(v) => set("enterToSend", v)} />
        </Row>
        <Row title="Muhakemeyi açık göster" desc="Modelin düşünme adımları varsayılan olarak açık gelsin.">
          <Switch label="Muhakemeyi açık göster" checked={settings.reasoningOpen} onChange={(v) => set("reasoningOpen", v)} />
        </Row>
      </Section>
    </>
  );
}

function AppearanceTab({ settings, set }: { settings: Settings; set: SetFn }) {
  const themes: { mode: ThemeMode; label: string }[] = [
    { mode: "light", label: "Açık" },
    { mode: "dark", label: "Koyu" },
    { mode: "system", label: "Sistem" },
  ];
  return (
    <>
      <Section title="Tema" desc="Siyah-beyaz, gözü yormayan sade bir görünüm.">
        <div className="grid grid-cols-3 gap-3 py-4">
          {themes.map((t) => (
            <ThemeCard key={t.mode} mode={t.mode} label={t.label} active={settings.theme === t.mode} onClick={() => set("theme", t.mode)} />
          ))}
        </div>
        <p className="flex items-center gap-2 py-3 text-xs text-muted">
          {settings.theme === "dark" ? <Moon size={13} /> : settings.theme === "light" ? <Sun size={13} /> : <Monitor size={13} />}
          {settings.theme === "system" ? "Cihazının temasını otomatik takip eder." : "Seçtiğin tema her zaman kullanılır."}
        </p>
      </Section>

      <Section title="Okunabilirlik">
        <Row title="Yazı boyutu" desc="Tüm arayüzün boyutunu ayarlar.">
          <Segmented
            value={settings.fontSize}
            onChange={(v) => set("fontSize", v)}
            options={[
              { value: "sm", label: "Küçük" },
              { value: "md", label: "Normal" },
              { value: "lg", label: "Büyük" },
            ]}
          />
        </Row>
      </Section>
    </>
  );
}

const PROMPT_MAX = 1500;

function InstructionsTab({ settings, set }: { settings: Settings; set: SetFn }) {
  const live = !!resolveApiKey(settings);
  return (
    <>
      <Section title="Özel talimatlar" desc="Sentez'in her sohbette dikkate alacağı kalıcı yönergeler.">
        <div className="py-4">
          <textarea
            value={settings.systemPrompt}
            onChange={(e) => set("systemPrompt", e.target.value.slice(0, PROMPT_MAX))}
            rows={7}
            placeholder={"Örn: Kısa ve net yanıtla. Kod örneklerinde TypeScript kullan. Bana \"sen\" diye hitap et."}
            className={cn(inputCls, "resize-none leading-6")}
          />
          <div className="mt-2 flex items-center justify-between text-xs text-muted">
            <span>{live ? "Her istekle birlikte modele gönderilir." : "Talimatlar yalnızca API anahtarı eklendiğinde etkili olur."}</span>
            <span className="tabular-nums">
              {settings.systemPrompt.length}/{PROMPT_MAX}
            </span>
          </div>
        </div>
      </Section>

      <Section title="Demo modu">
        <Row title="Yanıt hızı" desc="Yalnızca API anahtarı yokken üretilen demo yanıtların akış hızı.">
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
      </Section>
    </>
  );
}

function ApiTab({
  settings,
  set,
  models,
  status,
  onRefresh,
}: {
  settings: Settings;
  set: SetFn;
  models: ApiModel[];
  status: "loading" | "ok" | "error";
  onRefresh: () => void;
}) {
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  const [test, setTest] = useState<{ state: "idle" | "loading" | "ok" | "error"; msg?: string }>({ state: "idle" });

  const src = keySource(settings);
  const key = resolveApiKey(settings);

  useEffect(() => setTest({ state: "idle" }), [key]);

  const runTest = async () => {
    setTest({ state: "loading" });
    const r = await testApiKey(key);
    if (r.ok) setTest({ state: "ok" });
    else setTest({ state: "error", msg: ERRORS[r.code].title });
  };

  const copyBase = async () => {
    if (await copyText(API_BASE)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    }
  };

  const srcLabel = { settings: "Bu tarayıcıda kayıtlı anahtar", env: "Yapılandırmadaki (.env) anahtar", code: "Koddaki yerleşik anahtar", none: "" }[src];

  return (
    <>
      <Section title="Bağlantı">
        <Row title="Durum" desc={key ? srcLabel + " kullanılıyor." : "Anahtar yok. Sohbetler demo (sahte) yanıtlarla çalışır."}>
          <StatusPill tone={key ? "ok" : "off"}>{key ? "Canlı mod" : "Demo modu"}</StatusPill>
        </Row>
        <Row title="Uç nokta" desc="OpenAI uyumlu Sentez API adresi.">
          <button onClick={copyBase} className={cn(btnCls, "max-w-full font-mono text-xs")} title="Kopyala">
            <span className="truncate">{API_BASE.replace("https://", "")}</span>
            {copied ? <Check size={14} className="shrink-0" /> : <Copy size={14} className="shrink-0" />}
          </button>
        </Row>
      </Section>

      <Section title="API anahtarı" desc="Anahtar yalnızca bu tarayıcıda saklanır ve sadece Sentez API'ye gönderilir.">
        <div className="space-y-3 py-4">
          <div className="relative">
            <input
              type={show ? "text" : "password"}
              value={settings.apiKey}
              onChange={(e) => set("apiKey", e.target.value.trim())}
              placeholder="Anahtarını buraya yapıştır"
              autoComplete="off"
              spellCheck={false}
              className={cn(inputCls, "pr-11 font-mono")}
            />
            <button
              onClick={() => setShow((s) => !s)}
              aria-label={show ? "Anahtarı gizle" : "Anahtarı göster"}
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-fg"
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={runTest} disabled={!key || test.state === "loading"} className={btnCls}>
              {test.state === "loading" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              Anahtarı doğrula
            </button>
            {settings.apiKey && (
              <button onClick={() => set("apiKey", "")} className={btnCls}>
                <Trash2 size={14} /> Anahtarı sil
              </button>
            )}
            {test.state === "ok" && (
              <span className="animate-pop inline-flex items-center gap-1.5 text-[13px] text-emerald-600 dark:text-emerald-400">
                <Check size={14} /> Anahtar geçerli
              </span>
            )}
            {test.state === "error" && <span className="animate-pop text-[13px] text-red-500">{test.msg}</span>}
          </div>
        </div>
      </Section>

      <Section title="Modeller">
        <Row
          title={status === "ok" ? `${models.length} model kullanılabilir` : status === "error" ? "Model listesi alınamadı" : "Modeller yükleniyor…"}
          desc={status === "error" ? "Yerel liste gösteriliyor." : "Liste Sentez API'den canlı çekilir."}
        >
          <button onClick={onRefresh} className={btnCls} disabled={status === "loading"}>
            <RefreshCw size={14} className={cn(status === "loading" && "animate-spin")} /> Yenile
          </button>
        </Row>
        <div className="flex flex-wrap gap-2 py-4">
          {models.map((m) => (
            <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-xs ring-1 ring-line">
              {prettyName(m.id)}
              {isImageModel(m) && <span className="text-[10px] uppercase tracking-wide text-muted">görsel</span>}
            </span>
          ))}
        </div>
      </Section>
    </>
  );
}

function DataTab({ convs, onClearAll }: { convs: Conversation[]; onClearAll: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const msgCount = convs.reduce((n, c) => n + c.messages.length, 0);
  const bytes = useMemo(() => {
    try {
      return new Blob([localStorage.getItem("sentez:conversations") ?? ""]).size;
    } catch {
      return 0;
    }
  }, [convs]);

  const exportChats = () => {
    const blob = new Blob([JSON.stringify(convs, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    downloadFile("sentez-sohbetler.json", url);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
      <Section title="Depolama">
        <div className="grid grid-cols-3 gap-3 py-4">
          {[
            { v: convs.length, l: "Sohbet" },
            { v: msgCount, l: "Mesaj" },
            { v: formatSize(bytes), l: "Kullanılan alan" },
          ].map((s) => (
            <div key={s.l} className="rounded-2xl bg-surface px-4 py-3.5 ring-1 ring-line">
              <div className="text-xl font-semibold tabular-nums tracking-tight">{s.v}</div>
              <div className="mt-0.5 text-xs text-muted">{s.l}</div>
            </div>
          ))}
        </div>
        <p className="py-3 text-xs leading-5 text-muted">Sohbetlerin sunucuda değil, yalnızca bu tarayıcıda (localStorage) tutulur.</p>
      </Section>

      <Section title="Yönet">
        <Row title="Sohbetleri dışa aktar" desc="Tüm sohbetlerini JSON dosyası olarak indir.">
          <button onClick={exportChats} disabled={convs.length === 0} className={btnCls}>
            <Download size={14} /> Dışa aktar
          </button>
        </Row>
        <Row title="Tüm sohbetleri sil" desc="Bu işlem geri alınamaz.">
          {confirm ? (
            <div className="animate-pop flex gap-2">
              <button
                onClick={() => {
                  onClearAll();
                  setConfirm(false);
                }}
                autoFocus
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-500 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-red-600"
              >
                <Trash2 size={14} /> Evet, sil
              </button>
              <button onClick={() => setConfirm(false)} className={btnCls}>
                Vazgeç
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirm(true)}
              disabled={convs.length === 0}
              className={cn(btnCls, "text-red-500 dark:text-red-400")}
            >
              <Trash2 size={14} /> Tümünü sil
            </button>
          )}
        </Row>
      </Section>
    </>
  );
}

function AboutTab() {
  const mod = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";
  const shortcuts: { label: string; keys: string[] }[] = [
    { label: "Sohbetlerde ara", keys: [mod, "K"] },
    { label: "Mesajı gönder", keys: ["Enter"] },
    { label: "Alt satıra geç", keys: ["Shift", "Enter"] },
    { label: "Pencereyi kapat", keys: ["Esc"] },
  ];
  return (
    <>
      <Section title="Klavye kısayolları">
        {shortcuts.map((s) => (
          <Row key={s.label} title={s.label}>
            <div className="flex items-center gap-1">
              {s.keys.map((k, i) => (
                <span key={k} className="flex items-center gap-1">
                  {i > 0 && <span className="text-xs text-muted">+</span>}
                  <Kbd>{k}</Kbd>
                </span>
              ))}
            </div>
          </Row>
        ))}
      </Section>

      <Section title="Hakkında">
        <div className="flex items-center gap-4 py-4">
          <Logo size={44} />
          <div>
            <div className="text-[15px] font-semibold tracking-tight">Sentez</div>
            <div className="flex items-center gap-1.5 text-[13px] text-muted">
              <Info size={13} /> Sade, ferah bir yapay zeka sohbet arayüzü
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
