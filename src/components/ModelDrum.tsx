import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

export type DrumItem = { key: string; label: string; sub: string };

type Props = {
  items: DrumItem[];
  index: number;
  onChange: (index: number) => void;
  /** true olduğunda tambur yeniden "yuvarlanarak" gelir */
  active?: boolean;
  label?: string;
};

const W = 96;
const A = 0.5;
const DEG = (A * 180) / Math.PI;
const RZ = W / 2 / Math.tan(A / 2);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Vizör tamburu: model adları silindirin etrafında döner, çekip bırakınca en yakın modele oturur. */
export function ModelDrum({ items, index, onChange, active = true, label = "Model" }: Props) {
  const N = items.length;
  const finderRef = useRef<HTMLDivElement>(null);
  const drumRef = useRef<HTMLDivElement>(null);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const st = useRef({ pos: index, vel: 0, fade: 1, raf: 0, cur: index, dragging: false, moved: false });
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const reduce = useRef(typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const draw = useCallback(() => {
    const s = st.current;
    if (drumRef.current) drumRef.current.style.transform = `translateZ(${-RZ}px) rotateY(${-s.pos * DEG}deg)`;
    panels.current.forEach((el, i) => {
      if (!el) return;
      const a = (i - s.pos) * A;
      const cs = Math.cos(a);
      el.style.transform = `rotateY(${i * DEG}deg) translateZ(${RZ}px)`;
      el.style.opacity = Math.abs(a) > 1.35 ? "0" : ((0.18 + 0.82 * cs * cs * cs) * s.fade).toFixed(3);
    });
  }, []);

  const go = useCallback(
    (t: number) => {
      const s = st.current;
      cancelAnimationFrame(s.raf);
      if (reduce.current) {
        s.pos = t;
        s.vel = 0;
        draw();
        return;
      }
      const step = () => {
        s.vel += (t - s.pos) * 0.2;
        s.vel *= 0.7;
        s.pos += s.vel;
        draw();
        if (Math.abs(t - s.pos) > 0.001 || Math.abs(s.vel) > 0.001) s.raf = requestAnimationFrame(step);
        else {
          s.pos = t;
          s.vel = 0;
          draw();
        }
      };
      step();
    },
    [draw],
  );

  const setCur = useCallback((i: number) => {
    const s = st.current;
    if (i === s.cur) return;
    s.cur = i;
    onChangeRef.current(i);
    if (navigator.vibrate) {
      try {
        navigator.vibrate(4);
      } catch {
        /* yok say */
      }
    }
  }, []);

  const choose = useCallback(
    (i: number) => {
      const t = clamp(i, 0, N - 1);
      setCur(t);
      go(t);
    },
    [N, go, setCur],
  );

  // Dışarıdan seçim değişirse tamburu oraya çevir
  useEffect(() => {
    const s = st.current;
    s.cur = index;
    if (!s.dragging && active) go(index);
  }, [index, active, go]);

  // Açılış: tambur yan taraftan yuvarlanarak gelir
  useLayoutEffect(() => {
    const s = st.current;
    cancelAnimationFrame(s.raf);
    if (!active) return;
    if (reduce.current) {
      s.pos = index;
      s.fade = 1;
      draw();
      return;
    }
    s.pos = index - 2.8;
    s.vel = 0;
    s.fade = 0;
    draw();
    go(index);
    const t0 = performance.now();
    let f = 0;
    const fade = (now: number) => {
      const k = Math.min(1, (now - t0) / 320);
      s.fade = k;
      draw();
      if (k < 1) f = requestAnimationFrame(fade);
    };
    f = requestAnimationFrame(fade);
    return () => {
      cancelAnimationFrame(f);
      cancelAnimationFrame(s.raf);
      s.fade = 1;
    };
    // yalnızca açılış/öğe kümesi değişince
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, N]);

  // Tekerlek / izleme dörtgeni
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
        choose(st.current.cur + (acc > 0 ? 1 : -1));
        acc = 0;
        lock = now + 140;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [choose]);

  // Sürükle + fırlat
  const drag = useRef({ sx: 0, base: 0, lastP: 0, lastT: 0, v: 0 });
  const onPointerDown = (e: React.PointerEvent) => {
    const s = st.current;
    e.currentTarget.setPointerCapture(e.pointerId);
    s.dragging = true;
    s.moved = false;
    cancelAnimationFrame(s.raf);
    s.vel = 0;
    drag.current = { sx: e.clientX, base: s.pos, lastP: s.pos, lastT: performance.now(), v: 0 };
    finderRef.current?.classList.add("vf-drag");
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = st.current;
    if (!s.dragging) return;
    const d = drag.current;
    const dx = e.clientX - d.sx;
    if (Math.abs(dx) > 4) s.moved = true;
    s.pos = clamp(d.base - dx / (W * 0.85), -0.4, N - 0.6);
    draw();
    const now = performance.now();
    const dt = now - d.lastT;
    if (dt > 0) {
      d.v = 0.8 * d.v + 0.2 * ((s.pos - d.lastP) / dt);
      d.lastP = s.pos;
      d.lastT = now;
    }
    setCur(clamp(Math.round(s.pos), 0, N - 1));
  };
  const endDrag = () => {
    const s = st.current;
    if (!s.dragging) return;
    s.dragging = false;
    finderRef.current?.classList.remove("vf-drag");
    const t = clamp(Math.round(s.pos + drag.current.v * 160), 0, N - 1);
    setCur(t);
    go(t);
    setTimeout(() => {
      s.moved = false;
    }, 0);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const cur = st.current.cur;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") choose(cur + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") choose(cur - 1);
    else if (e.key === "Home") choose(0);
    else if (e.key === "End") choose(N - 1);
    else return;
    e.preventDefault();
  };

  useEffect(() => () => cancelAnimationFrame(st.current.raf), []);

  const cur = items[clamp(index, 0, N - 1)];

  return (
    <div className="vf-plate">
      <div
        ref={finderRef}
        className="vf-finder"
        tabIndex={0}
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={N - 1}
        aria-valuenow={index}
        aria-valuetext={cur ? `${cur.label}, ${cur.sub}` : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
      >
        <div className="vf-mark" />
        <div className="vf-drum" ref={drumRef}>
          {items.map((m, i) => (
            <div
              key={m.key}
              ref={(el) => {
                panels.current[i] = el;
              }}
              className={`vf-panel${i === index ? " vf-on" : ""}`}
              onClick={() => {
                if (!st.current.moved) choose(i);
              }}
            >
              {m.label}
              <small>{m.sub}</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
