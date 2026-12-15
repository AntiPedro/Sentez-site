import { useEffect, useState } from "react";
import { Terminal } from "lucide-react";
import { agentAutoOn, bridgeAlive, canEmbedRunner, openAgentTerminal, setAgentAuto, showAgentPanel, type BridgeInfo } from "../lib/sandboxBridge";
import { cn } from "../utils/cn";
import { Row, StatusPill, Switch, btnCls, inputCls } from "./SettingsUi";

const WISP_KEY = "sentez:wisp";

/** Ajan terminali sekmesini açar, durumunu gösterir; isteğe bağlı Wisp (ağ) adresi. */
export function AgentTerminalSettings() {
  const [info, setInfo] = useState<BridgeInfo | null | undefined>(undefined);
  const [blocked, setBlocked] = useState(false);
  const embed = canEmbedRunner();
  const [auto, setAuto] = useState(agentAutoOn);
  const [wisp, setWisp] = useState(() => localStorage.getItem(WISP_KEY) ?? "");

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const r = await bridgeAlive();
      if (alive) setInfo(r);
    };
    void tick();
    const t = setInterval(tick, 3000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const saveWisp = (v: string) => {
    const t = v.trim();
    setWisp(v);
    if (!t) localStorage.removeItem(WISP_KEY);
    else if (/^wss?:\/\//i.test(t)) localStorage.setItem(WISP_KEY, t);
  };
  const wispBad = wisp.trim() !== "" && !/^wss?:\/\//i.test(wisp.trim());

  const pill =
    info === undefined ? (
      <StatusPill tone="load">Kontrol ediliyor…</StatusPill>
    ) : info === null ? (
      <StatusPill tone="off">Kapalı</StatusPill>
    ) : info.phase === "ready" ? (
      <StatusPill tone="ok">Hazır{info.python ? " · bash + python" : " · bash"}</StatusPill>
    ) : info.phase === "loading" ? (
      <StatusPill tone="load">Paketler yükleniyor…</StatusPill>
    ) : (
      <StatusPill tone="warn">Hata</StatusPill>
    );

  return (
    <>
      <Row
        title="Ajan terminali"
        desc={
          <>
            Ajanın <code>bash</code>/<code>files</code> araçları için tarayıcıda çalışan, kalıcı bir Wasmer sandbox'ı (/workspace).
            {embed ? " Sayfanın içinde arka planda çalışır; ayrı sekme gerekmez. Sayfayı yenilersen çalışma alanı sıfırlanır." : " Bu tarayıcı çapraz-köken yalıtımı desteklemiyor (ör. Safari); terminal ayrı bir sekmede açılır ve sekme açık kalmalı."}
            {info?.phase === "error" && <span className="mt-1 block text-red-500">{info.message}</span>}
            {blocked && <span className="mt-1 block text-red-500">Açılır pencere engellendi; tarayıcıdan bu site için izin ver.</span>}
          </>
        }
      >
        <div className="flex items-center gap-2.5">
          {pill}
          {embed ? (
            <>
              <button className={btnCls} disabled={!auto} onClick={() => showAgentPanel(true)}>
                <Terminal size={14} /> Göster
              </button>
              <Switch
                checked={auto}
                label="Ajan terminalini otomatik başlat"
                onChange={(v) => {
                  setAuto(v);
                  setAgentAuto(v);
                }}
              />
            </>
          ) : (
            <button className={btnCls} onClick={() => setBlocked(!openAgentTerminal())}>
              <Terminal size={14} /> {info ? "Sekmeye git" : "Ajan terminalini aç"}
            </button>
          )}
        </div>
      </Row>
      <Row
        stack
        title="Wisp ağ sunucusu (isteğe bağlı)"
        desc="npm install, pip, git clone gibi ağ gerektiren komutlar bir Wisp sunucusu ister. Varsayılan KAPALI. Doldurursan ajan terminalini yeniden başlat; ağa çıkabilecek komutlar (curl, wget, git push…) için sana onay sorulur."
      >
        <input
          value={wisp}
          onChange={(e) => saveWisp(e.target.value)}
          placeholder="wss://sunucun.example/wisp/"
          autoComplete="off"
          spellCheck={false}
          className={cn(inputCls, "font-mono", wispBad && "ring-red-500/60")}
        />
        {wispBad && <div className="mt-1 text-[13px] text-red-500">Adres ws:// veya wss:// ile başlamalı.</div>}
      </Row>
    </>
  );
}
