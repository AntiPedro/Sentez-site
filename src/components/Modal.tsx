import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "../utils/cn";

type Props = {
  onClose: () => void;
  children: (close: () => void) => React.ReactNode;
  className?: string;
  /** "top" arama gibi üstten açılanlar için */
  align?: "center" | "top";
};

/** Giriş + çıkış animasyonlu modal. Kapanırken önce animasyon oynar, sonra onClose çağrılır. */
export function Modal({ onClose, children, className, align = "center" }: Props) {
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    setTimeout(onClose, 170);
  }, [onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  return (
    <div
      onMouseDown={close}
      className={cn(
        "fixed inset-0 z-[60] flex justify-center bg-black/35 p-4 backdrop-blur-[3px] dark:bg-black/50",
        align === "top" ? "items-start pt-[12vh]" : "items-center",
        closing ? "animate-fade-out" : "animate-fade-in",
      )}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className={cn(
          "w-full overflow-hidden rounded-[28px] border border-line bg-panel shadow-[var(--c-shadow)]",
          closing ? "animate-pop-out" : "animate-pop",
          className,
        )}
      >
        {children(close)}
      </div>
    </div>
  );
}
