import { Trash2 } from "lucide-react";
import type { MetaApi } from "../lib/useMeta";
import { dayKey } from "../lib/useMeta";
import { Section, btnCls } from "./SettingsUi";

export type Ext = { metaApi: MetaApi };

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

      <Section title="Son 14 gün" desc="Günlük yanıt sayısı.">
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
