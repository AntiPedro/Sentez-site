import { useState } from "react";
import { Check, Cloud, Loader2, LogIn, LogOut, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import type { Settings } from "../types";
import type { AuthApi } from "../lib/useAuth";
import type { SyncApi } from "../lib/useSync";
import type { MetaApi } from "../lib/useMeta";
import { dayKey } from "../lib/useMeta";
import { supabaseFromEnv } from "../lib/supabase";
import { Row, Section, Segmented, StatusPill, Switch, btnCls, inputCls } from "./SettingsUi";
import { cn } from "../utils/cn";

export type Ext = { auth: AuthApi; sync: SyncApi; metaApi: MetaApi; onOpenAuth: () => void };
type SetFn = <K extends keyof Settings>(k: K, v: Settings[K]) => void;

const ago = (ts: number | null) => {
  if (!ts) return "henüz yok";
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 10) return "az önce";
  if (s < 60) return `${s} sn önce`;
  if (s < 3600) return `${Math.round(s / 60)} dk önce`;
  return new Date(ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
};

/* ───────────── Hesap & eşitleme ───────────── */

export function AccountTab({ settings, set, ext }: { settings: Settings; set: SetFn; ext: Ext }) {
  const { auth, sync } = ext;
  const fromEnv = supabaseFromEnv();
  const [showSql, setShowSql] = useState(false);
  const tone = sync.status === "error" ? "warn" : sync.status === "syncing" ? "load" : auth.user ? "ok" : "off";

  return (
    <>
      <Section title="Hesap" desc="Giriş yapınca sohbetlerin, klasörlerin ve hafızan telefon ile bilgisayar arasında otomatik eşitlenir.">
        {auth.user ? (
          <>
            <Row title={auth.user.email ?? "Hesabım"} desc={`Son eşitleme: ${ago(sync.lastSync)}`}>
              <StatusPill tone={tone}>
                {sync.status === "syncing" ? "Eşitleniyor…" : sync.status === "error" ? "Hata" : "Bağlı"}
              </StatusPill>
            </Row>
            {sync.error && <p className="py-3 text-[13px] leading-5 text-red-500">{sync.error}</p>}
            <div className="flex flex-wrap gap-2 py-4">
              <button onClick={() => sync.syncNow()} disabled={sync.status === "syncing"} className={btnCls}>
                {sync.status === "syncing" ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                Şimdi eşitle
              </button>
              <button onClick={() => auth.signOut()} className={btnCls}>
                <LogOut size={14} />
                Çıkış yap
              </button>
            </div>
          </>
        ) : (
          <Row
            title={auth.configured ? "Giriş yapılmadı" : "Supabase bağlı değil"}
            desc={auth.configured ? "E-posta veya Google ile giriş yap." : "Aşağıdan Supabase adresini ve anon anahtarını gir."}
          >
            {auth.configured && (
              <button onClick={ext.onOpenAuth} className={btnCls}>
                <LogIn size={14} />
                Giriş yap
              </button>
            )}
          </Row>
        )}
      </Section>

      <Section
        title="Supabase bağlantısı"
        desc={fromEnv ? "Bu site yapılandırma dosyasındaki (.env) Supabase projesini kullanıyor. Aşağıdaki alanlar doldurulursa onların önüne geçer." : "Kendi Supabase projeni bağla. Anon anahtar herkese açık olabilir; verini satır güvenliği (RLS) korur."}
      >
        <div className="space-y-3 py-4">
          <input
            value={settings.supabaseUrl}
            onChange={(e) => set("supabaseUrl", e.target.value.trim())}
            placeholder="https://xxxx.supabase.co"
            spellCheck={false}
            autoComplete="off"
            className={cn(inputCls, "font-mono")}
          />
          <input
            value={settings.supabaseKey}
            onChange={(e) => set("supabaseKey", e.target.value.trim())}
            placeholder="anon public anahtarı"
            spellCheck={false}
            autoComplete="off"
            className={cn(inputCls, "font-mono")}
          />
          <button onClick={() => setShowSql((v) => !v)} className="text-[13px] text-muted underline underline-offset-2 hover:text-fg">
            {showSql ? "Kurulum adımlarını gizle" : "Kurulum nasıl yapılır?"}
          </button>
          {showSql && (
            <ol className="list-decimal space-y-1.5 pl-5 text-[13px] leading-6 text-muted">
              <li>supabase.com'da ücretsiz bir proje oluştur.</li>
              <li>
                Depodaki <code className="rounded bg-surface px-1">supabase/schema.sql</code> dosyasını SQL Editor'de çalıştır (tablolar ve güvenlik kuralları).
              </li>
              <li>Project Settings → API'den "Project URL" ve "anon public" anahtarını buraya yapıştır.</li>
              <li>Authentication → URL Configuration'a sitenin adresini ekle (Google girişi için Providers → Google'ı da aç).</li>
            </ol>
          )}
        </div>
      </Section>
    </>
  );
}

/* ───────────── Hafıza ───────────── */

export function MemoryTab({ settings, set, ext }: { settings: Settings; set: SetFn; ext: Ext }) {
  const { memories, addMemory, updateMemory, removeMemory, clearMemories } = ext.metaApi;
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");

  return (
    <>
      <Section title="Hafıza" desc="Sentez, sohbetlerde öğrendiği kalıcı bilgileri (adın, işin, tercihlerin) sonraki sohbetlerde de kullanır. 'Şunu hatırla: …' diyerek de ekleyebilirsin.">
        <Row title="Hafızayı kullan" desc="Kapalıyken hiçbir bilgi kaydedilmez ve yanıtlara eklenmez.">
          <Switch checked={settings.memoryEnabled} onChange={(v) => set("memoryEnabled", v)} label="Hafızayı kullan" />
        </Row>
      </Section>

      <Section title={`Hatırladıklarım (${memories.length})`}>
        <form
          className="flex gap-2 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (addMemory(draft)) setDraft("");
          }}
        >
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Örn. Yazılım geliştiriciyim, kısa cevapları severim" maxLength={300} className={inputCls} />
          <button type="submit" disabled={draft.trim().length < 3} className={cn(btnCls, "shrink-0")}>
            <Plus size={14} />
            Ekle
          </button>
        </form>
        {memories.length === 0 ? (
          <p className="py-4 text-[13px] text-muted">Henüz kayıtlı bir şey yok.</p>
        ) : (
          memories.map((m) => (
            <div key={m.id} className="flex items-start gap-2 py-3">
              {editing === m.id ? (
                <>
                  <input autoFocus value={text} onChange={(e) => setText(e.target.value)} className={inputCls} onKeyDown={(e) => e.key === "Enter" && (updateMemory(m.id, text), setEditing(null))} />
                  <button aria-label="Kaydet" onClick={() => (updateMemory(m.id, text), setEditing(null))} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-hover">
                    <Check size={15} />
                  </button>
                  <button aria-label="Vazgeç" onClick={() => setEditing(null)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-hover">
                    <X size={15} />
                  </button>
                </>
              ) : (
                <>
                  <p className="min-w-0 flex-1 py-1.5 text-sm leading-5">{m.text}</p>
                  <button aria-label="Düzenle" onClick={() => (setText(m.text), setEditing(m.id))} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-hover hover:text-fg">
                    <Pencil size={14} />
                  </button>
                  <button aria-label="Sil" onClick={() => removeMemory(m.id)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-hover hover:text-fg">
                    <Trash2 size={14} />
                  </button>
                </>
              )}
            </div>
          ))
        )}
        {memories.length > 0 && (
          <div className="py-4">
            <button onClick={() => window.confirm("Tüm hafıza silinsin mi?") && clearMemories()} className={btnCls}>
              <Trash2 size={14} />
              Hepsini unut
            </button>
          </div>
        )}
      </Section>
    </>
  );
}

/* ───────────── Kullanım ───────────── */

const nf = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

export function UsageTab({ ext }: { ext: Ext }) {
  const { usageByDay, clearUsage } = ext.metaApi;
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const k = dayKey(d);
    return { k, d, u: usageByDay[k] ?? { msgs: 0, tokensIn: 0, tokensOut: 0, images: 0 } };
  });
  const sum = (n: number) => {
    const out = { msgs: 0, tokens: 0, images: 0 };
    for (let i = 0; i < n; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const u = usageByDay[dayKey(d)];
      if (u) {
        out.msgs += u.msgs;
        out.tokens += u.tokensIn + u.tokensOut;
        out.images += u.images;
      }
    }
    return out;
  };
  const periods = [
    { label: "Bugün", ...sum(1) },
    { label: "Son 7 gün", ...sum(7) },
    { label: "Son 30 gün", ...sum(30) },
  ];
  const max = Math.max(1, ...days.map((d) => d.u.msgs));

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        {periods.map((p) => (
          <div key={p.label} className="rounded-2xl bg-surface p-4 ring-1 ring-line">
            <div className="text-xs text-muted">{p.label}</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{p.msgs}</div>
            <div className="text-[13px] text-muted">
              yanıt · ~{nf(p.tokens)} token{p.images ? ` · ${p.images} görsel` : ""}
            </div>
          </div>
        ))}
      </div>

      <Section title="Son 14 gün" desc="Günlük yanıt sayısı. Giriş yaptıysan tüm cihazların toplamıdır.">
        <div className="flex h-36 items-end gap-1.5 py-4" role="img" aria-label="Günlük kullanım grafiği">
          {days.map(({ k, d, u }) => (
            <div key={k} className="group/b flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={`${d.toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}: ${u.msgs} yanıt, ~${nf(u.tokensIn + u.tokensOut)} token`}>
              <div className="w-full rounded-t-md bg-ink/80 transition-all group-hover/b:bg-ink" style={{ height: `${Math.max(u.msgs ? 6 : 2, (u.msgs / max) * 100)}%`, opacity: u.msgs ? 1 : 0.2 }} />
              <span className="text-[10px] text-muted tabular-nums">{d.getDate()}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Not">
        <p className="py-4 text-[13px] leading-6 text-muted">
          Token sayıları metin uzunluğundan tahmin edilir; gerçek faturalandırma değerleriyle birebir aynı olmayabilir.
        </p>
        <button onClick={() => window.confirm("Bu cihazın kullanım sayaçları sıfırlansın mı?") && clearUsage()} className={btnCls}>
          <Trash2 size={14} />
          Sayaçları sıfırla
        </button>
      </Section>
    </>
  );
}

/* ───────────── Özellikler (web, ses, kod paneli, belge) ───────────── */

const LANGS = [
  { value: "tr-TR", label: "Türkçe" },
  { value: "en-US", label: "English" },
  { value: "de-DE", label: "Deutsch" },
];

export function FeaturesTab({ settings, set }: { settings: Settings; set: SetFn }) {
  return (
    <>
      <Section title="Web araması" desc="Mesaj kutusundaki + menüsünden 'Web'de ara'yı açınca Sentez yanıtlamadan önce internette arar ve kaynakları gösterir.">
        <Row
          stack
          title="Tavily API anahtarı (isteğe bağlı)"
          desc="Boş bırakırsan Vikipedi (Türkçe + İngilizce) kullanılır. Tavily anahtarıyla genel web sonuçları gelir (tavily.com'dan ücretsiz alınabilir)."
        >
          <input
            type="password"
            value={settings.searchKey}
            onChange={(e) => set("searchKey", e.target.value.trim())}
            placeholder="tvly-…"
            autoComplete="off"
            spellCheck={false}
            className={cn(inputCls, "font-mono")}
          />
        </Row>
      </Section>

      <Section title="Ses" desc="Mikrofon düğmesiyle konuşarak yaz, yanıtların altındaki hoparlör düğmesiyle sesli dinle. Tarayıcının ses özelliklerini kullanır.">
        <Row title="Dil">
          <Segmented value={settings.voiceLang} options={LANGS} onChange={(v) => set("voiceLang", v)} />
        </Row>
        <Row title="Yanıtları otomatik sesli oku" desc="Her yanıt bittiğinde otomatik okunur.">
          <Switch checked={settings.autoRead} onChange={(v) => set("autoRead", v)} label="Otomatik oku" />
        </Row>
      </Section>

      <Section title="Kod paneli" desc="Sentez bir site ya da kod yazdığında sağ panelde kod ve canlı önizleme görünür.">
        <Row title="Kod yazılınca paneli otomatik aç" desc="Kapalıyken kod bloklarındaki 'Yan panel' düğmesiyle açarsın.">
          <Switch checked={settings.autoOpenCode} onChange={(v) => set("autoOpenCode", v)} label="Kod panelini otomatik aç" />
        </Row>
      </Section>

      <Section title="Belgeden soru sorma" desc="Mesaj kutusuna PDF, Word (.docx), metin, CSV, JSON veya kod dosyası ekle ve içeriği hakkında soru sor. Uzun belgelerde sorunla en alakalı bölümler seçilir.">
        <div className="flex items-center gap-2 py-4 text-[13px] text-muted">
          <Cloud size={14} className="shrink-0" />
          Belgeler tarayıcıda okunur; yalnızca ilgili metin parçaları modele gönderilir.
        </div>
      </Section>
    </>
  );
}
