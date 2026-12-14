import { cn } from "../utils/cn";
export function Section({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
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

export function Row({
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

export const inputCls =
  "w-full rounded-xl bg-surface px-3.5 py-2.5 text-sm outline-none ring-1 ring-line transition placeholder:text-muted/70 focus:ring-2 focus:ring-fg/30";

export const btnCls =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-surface px-3.5 py-2 text-sm ring-1 ring-line transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface";

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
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

export function Segmented<T extends string>({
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

export function StatusPill({ tone, children }: { tone: "ok" | "warn" | "off" | "load"; children: React.ReactNode }) {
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

