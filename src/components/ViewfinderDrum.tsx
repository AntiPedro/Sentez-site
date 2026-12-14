import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "../utils/cn";

export type DrumItem = { id: string; label: string; sub?: string };

type Props = {
  items: DrumItem[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
};

const W = 96; // panel genişliği
const A = 0.5; // iki panel arası açı (rad)
const DEG = (A * 180) / Math.PI;
const RZ = W / 2 / Math.tan(A / 2);

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Vizör davulu: model adları koyu metal bir silindirin etrafına sarılır; sürükle, fırlat, kaydır. */
export function ViewfinderDrum({ items, value, onChange, ariaLabel = "Model" }: Props) {
  const N = items.length;
  const idx = Math.max(0, items.findIndex((m) => m.id === value));
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const [pos, setPos] = useState(() => (reduce ? idx : idx - 2.6));
  const [fade, setFade] = useState(reduce ? 1 : 0);

  const finderRef = useRef<HTMLDivElement>(null);
  const posRef = useRef(pos);
  const velRef = useRef(0);
  const raf = useRef(0);
  const dragging = useRef(false);
  const moved = useRef(false);
  const curRef = useRef(idx);
  const itemsRef = useRef(items);
  const onChangeRef = useRef(onChange);
  itemsRef.current = items;
  onChangeRef.current = onChange;
  curRef.current = idx;

  const draw = useCallback((p: number) => {
    posRef.current = p;
    setPos(p);
  }, []);

  const go = useCallback(
    (t: number) => {
      cancelAnimationFrame(raf.current);
      if (reduce) {
        velRef.current = 0;
        draw(t);
        return;
      }
      const step = () => {
        velRef.current += (t - posRef.current) * 0.2;
        velRef.current *= 0.7;
        const p = posRef.current + velRef.current;
        if (Math.abs(t - p) > 0.001 || Math.abs(velRef.current) > 0.001) {
          draw(p);
          raf.current = requestAnimationFrame(step);
        } else {
          velRef.current = 0;
          draw(t);
        }
      };
      step();
    },
    [draw, reduce],
  );

  // Yeni davul içeri yuvarlanır ve belirir
  useEffect(() => {
    let f = 0;
    if (!reduce) {
      const t0 = performance.now();
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / 320);
        setFade(k);
        if (k < 1) f = requestAnimationFrame(tick);
      };
      f = requestAnimationFrame(tick);
    }
    go(idx);
    return () => cancelAnimationFrame(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dışarıdan seçim değişirse davul oraya döner
  useEffect(() => {
    if (!dragging.current) go(idx);
  }, [idx, go]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const buzz = () => {
    try {
      navigator.vibrate?.(4);
    } catch {
      /* titreşim yok */
    }
  };

  const choose = useCallback(
    (i: number) => {
      const t = clamp(i, 0, itemsRef.current.length - 1);
      const it = itemsRef.current[t];
      if (it && it.id !== itemsRef.current[curRef.current]?.id) {
        onChangeRef.current(it.id);
        buzz();
      }
      go(t);
    },
    [go],
  );

  // Sürükle + fırlat
  const drag = useRef({ sx: 0, base: 0, lastP: 0, lastT: 0, v: 0 });
  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = true;
    moved.current = false;
    cancelAnimationFrame(raf.current);
    velRef.current = 0;
    drag.current = { sx: e.clientX, base: posRef.current, lastP: posRef.current, lastT: performance.now(), v: 0 };
    finderRef.current?.classList.add("!cursor-grabbing");
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const d = drag.current;
    const dx = e.clientX - d.sx;
    if (Math.abs(dx) > 4) moved.current = true;
    const p = clamp(d.base - dx / (W * 0.85), -0.4, N - 0.6);
    draw(p);
    const now = performance.now();
    const dt = now - d.lastT;
    if (dt > 0) {
      d.v = 0.8 * d.v + 0.2 * ((p - d.lastP) / dt);
      d.lastP = p;
      d.lastT = now;
    }
    const it = items[clamp(Math.round(p), 0, N - 1)];
    if (it && it.id !== items[curRef.current]?.id) {
      onChange(it.id);
      buzz();
    }
  };
  const endDrag = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    dragging.current = false;
    finderRef.current?.classList.remove("!cursor-grabbing");
    // Pointer capture yüzünden click panele ulaşmaz; dokunulan paneli konumdan bul
    if (!moved.current && e.type === "pointerup") {
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-i]");
      if (hit) {
        choose(Number(hit.dataset.i));
        return;
      }
    }
    choose(Math.round(posRef.current + drag.current.v * 160));
    setTimeout(() => {
      moved.current = false;
    }, 0);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const k = e.key;
    let d = 0;
    if (k === "ArrowRight" || k === "ArrowUp") d = 1;
    else if (k === "ArrowLeft" || k === "ArrowDown") d = -1;
    else if (k === "Home") {
      e.preventDefault();
      choose(0);
      return;
    } else if (k === "End") {
      e.preventDefault();
      choose(N - 1);
      return;
    }
    if (d) {
      e.preventDefault();
      choose(curRef.current + d);
    }
  };

  // Tekerlek / izleme dörtgeni (sayfa kaymasın diye passive olmadan)
  useEffect(() => {
    const el = finderRef.current;
    if (!el) return;
    let acc = 0;
    let lock = 0;
    const onWheel = (e: WheelEvent) => {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!d) return;
      e.preventDefault();
      const now = performance.now();
      if (now < lock) return;
      acc += d;
      if (Math.abs(acc) > 30) {
        choose(curRef.current + (acc > 0 ? 1 : -1));
        acc = 0;
        lock = now + 140;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [choose]);

  return (
    <div className="relative overflow-hidden rounded-[14px] bg-[linear-gradient(180deg,#3c3c40,#18181a_60%,#0d0d0e)] shadow-[inset_0_0_0_2px_#55555a,inset_0_10px_16px_rgba(255,255,255,.06)]">
      <div
        ref={finderRef}
        tabIndex={0}
        role="slider"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={Math.max(0, N - 1)}
        aria-valuenow={idx}
        aria-valuetext={items[idx] ? `${items[idx].label}${items[idx].sub ? ", " + items[idx].sub : ""}` : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        className={cn(
          "relative h-[104px] cursor-grab select-none outline-none [perspective:520px] [touch-action:pan-y]",
          "focus-visible:rounded-[14px] focus-visible:shadow-[inset_0_0_0_2px_#fff]",
        )}
      >
        {/* tambur gölgelemesi + cam parlaması */}
        <div className="pointer-events-none absolute inset-0 z-[2] bg-[linear-gradient(90deg,rgba(0,0,0,.85),rgba(0,0,0,.2)_24%,rgba(255,255,255,.08)_50%,rgba(0,0,0,.2)_76%,rgba(0,0,0,.85))]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[3] h-[42%] bg-[linear-gradient(180deg,rgba(255,255,255,.14),rgba(255,255,255,0))]" />
        {/* indeks işareti */}
        <div className="pointer-events-none absolute left-1/2 top-2 z-[4] -ml-[7px] h-0 w-0 border-[7px] border-transparent border-t-[10px] border-t-white drop-shadow-[0_0_5px_rgba(255,255,255,.65)]" />

        <div
          className="absolute left-1/2 top-9 h-14 w-0 [transform-style:preserve-3d]"
          style={{ transform: `translateZ(${-RZ}px) rotateY(${-pos * DEG}deg)` }}
        >
          {items.map((m, i) => {
            const a = (i - pos) * A;
            const cs = Math.cos(a);
            const opacity = Math.abs(a) > 1.35 ? 0 : (0.18 + 0.82 * cs * cs * cs) * fade;
            const on = i === idx;
            return (
              <div
                key={m.id}
                data-i={i}
                className={cn(
                  "absolute -left-12 top-0 h-14 w-24 cursor-pointer pt-[15px] text-center text-sm font-medium [backface-visibility:hidden]",
                  "border-x border-l-white/20 border-r-black/60",
                  "bg-[repeating-linear-gradient(90deg,rgba(255,255,255,.22)_0_1px,transparent_1px_12px)] bg-[length:100%_8px] bg-top bg-no-repeat",
                  on ? "text-white [text-shadow:0_0_10px_rgba(255,255,255,.6)]" : "text-[#85858b]",
                )}
                style={{ transform: `rotateY(${i * DEG}deg) translateZ(${RZ}px)`, opacity: Number(opacity.toFixed(3)) }}
              >
                {m.label}
                {m.sub && <small className="mt-px block text-[10px] font-normal opacity-80">{m.sub}</small>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
