import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { AUTO_EVENT, PANEL_EVENT, TERMINAL_PATH, agentAutoOn, canEmbedRunner } from "../lib/sandboxBridge";
import { cn } from "../utils/cn";

/**
 * Ajan terminalini (Wasmer sandbox) ana sayfanın içinde, görünmez bir iframe olarak çalıştırır.
 * Ayrı sekme gerekmez; Ayarlar → Ajan'dan "Göster" ile köşede canlı terminal paneli açılır.
 * Sayfa yalıtımlı değilse (Safari) hiçbir şey yapmaz; eski sekme yöntemi kullanılır.
 */
export function AgentRunnerHost() {
  const [auto, setAuto] = useState(agentAutoOn);
  const [started, setStarted] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const onAuto = () => setAuto(agentAutoOn());
    const onPanel = (e: Event) => setShow(!!(e as CustomEvent).detail);
    addEventListener(AUTO_EVENT, onAuto);
    addEventListener(PANEL_EVENT, onPanel);
    return () => {
      removeEventListener(AUTO_EVENT, onAuto);
      removeEventListener(PANEL_EVENT, onPanel);
    };
  }, []);

  // İlk boyamayı geciktirmemek için kısa bir süre sonra başlat
  useEffect(() => {
    if (!auto || !canEmbedRunner()) {
      setStarted(false);
      setShow(false);
      return;
    }
    const t = setTimeout(() => setStarted(true), 800);
    return () => clearTimeout(t);
  }, [auto]);

  if (!started) return null;
  return (
    <div
      className={cn(
        "fixed z-50 flex flex-col overflow-hidden rounded-2xl border border-line bg-[#0d0d0d] shadow-2xl",
        show
          ? "bottom-4 right-4 h-[360px] w-[min(580px,calc(100vw-2rem))]"
          : "pointer-events-none left-0 top-0 h-[300px] w-[520px] opacity-0",
      )}
      aria-hidden={!show}
    >
      {show && (
        <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5 text-[12px] text-neutral-400">
          <span>Ajan terminali</span>
          <button type="button" aria-label="Kapat" onClick={() => setShow(false)} className="rounded-md p-1 hover:bg-white/10 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}
      <iframe src={`${TERMINAL_PATH}?embed=1`} title="Ajan terminali" tabIndex={show ? 0 : -1} className="min-h-0 w-full flex-1 border-0" />
    </div>
  );
}
