import { useEffect, useRef, useState } from "react";
import { Download, Puzzle } from "lucide-react";
import type { Conversation } from "../types";
import { PLUGINS } from "../lib/plugins";
import { cn } from "../utils/cn";

const BUTTON = "flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-150 hover:bg-surface";

function download(chat: Conversation) {
  const body = chat.messages.map((m) => `## ${m.role === "user" ? "Sen" : "Sentez"}\n\n${m.content}`).join("\n\n");
  const url = URL.createObjectURL(new Blob([`# ${chat.title}\n\n${body}\n`], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${chat.title.replace(/[\\/:*?"<>|…]+/g, "").trim() || "sohbet"}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

export function HeaderActions({
  chat,
  enabled,
  onToggle,
}: {
  chat?: Conversation;
  enabled: string[];
  onToggle: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      {!!chat?.messages.length && (
        <button onClick={() => download(chat)} aria-label="Sohbeti indir" title="Sohbeti indir" className={BUTTON}>
          <Download size={18} />
        </button>
      )}
      <div ref={ref} className="relative">
        <button
          onClick={() => setOpen((o) => !o)}
          aria-label="Eklentiler"
          aria-expanded={open}
          title="Eklentiler"
          className={cn(BUTTON, "relative")}
        >
          <Puzzle size={18} />
          {enabled.length > 0 && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-ink" />}
        </button>
        {open && (
          <div className="animate-fade-in absolute right-0 top-full z-30 mt-2 w-60 rounded-2xl border border-line bg-panel p-1.5 shadow-[var(--c-shadow)]">
            <div className="px-3 pb-1 pt-2 text-xs text-muted">Eklentiler</div>
            {PLUGINS.map((p) => {
              const on = enabled.includes(p.id);
              return (
                <button
                  key={p.id}
                  role="switch"
                  aria-checked={on}
                  onClick={() => onToggle(p.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-hover"
                >
                  {p.name}
                  <span className={cn("flex h-5 w-9 shrink-0 rounded-full p-0.5 transition-colors", on ? "bg-ink" : "bg-line")}>
                    <span className={cn("h-4 w-4 rounded-full bg-bg shadow transition-transform", on && "translate-x-4")} />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
