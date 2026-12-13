import { useEffect, useRef } from "react";
import { cn } from "../utils/cn";

type Props = {
  open: boolean;
  onClose: () => void;
  trigger: React.ReactNode;
  children: React.ReactNode;
  align?: "left" | "right";
  className?: string;
  /** Yaylanarak açılan "balon" efekti */
  bouncy?: boolean;
};

/** Yukarı doğru açılan, giriş/çıkış geçişli açılır panel. */
export function Popover({ open, onClose, trigger, children, align = "left", className, bouncy }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <div ref={ref} className="relative">
      {trigger}
      <div
        inert={!open}
        aria-hidden={!open}
        className={cn(
          "absolute bottom-full z-30 mb-2 rounded-2xl border border-line bg-panel p-1.5 shadow-[var(--c-shadow)]",
          "transition-[opacity,transform] duration-200 ease-out-soft will-change-transform",
          align === "left" ? "left-0 origin-bottom-left" : "right-0 origin-bottom-right",
          open ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-2 scale-95 opacity-0",
          bouncy && "duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
          bouncy && !open && "translate-y-4 scale-75",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}
