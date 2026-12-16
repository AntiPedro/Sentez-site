import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, BookOpen, Bug, Code2, Image as ImageIcon, MessageCircle, PanelLeft, PauseCircle, Settings as SettingsIcon, SquareCode } from "lucide-react";
import type { Effort, Settings } from "./types";
import { greeting, loadJSON, saveJSON } from "./lib/utils";
import { useModels } from "./lib/useModels";
import { isEnded, useChat } from "./lib/useChat";
import { isImageModel, prettyName } from "./lib/models";
import { HeaderActions } from "./components/HeaderActions";
import { Sidebar } from "./components/Sidebar";
import { CodePanel } from "./components/CodePanel";
import { ShareModal } from "./components/ShareModal";
import { CodePanelContext } from "./lib/codePanel";
import { extractCodeBlocks, hasOpenFence } from "./lib/codeBlocks";
import { useMeta, dayKey } from "./lib/useMeta";
import { speak } from "./lib/speech";
import { Composer } from "./components/Composer";
import { MessageItem } from "./components/MessageItem";
import { SearchModal } from "./components/SearchModal";
import type { SettingsTab } from "./components/SettingsModal";

const SettingsModal = lazy(() => import("./components/SettingsModal").then((m) => ({ default: m.SettingsModal })));
import { resolveApiKey } from "./lib/api";
import { cn } from "./utils/cn";
import { AgentRunnerHost } from "./components/AgentRunnerHost";

const DEFAULT_SETTINGS: Settings = {
  theme: "light",
  userName: "",
  speed: "normal",
  reasoningOpen: false,
  apiKey: "",
  apiProvider: "nvidia",
  nimKey: "",
  systemPrompt: "",
  fontSize: "md",
  enterToSend: true,
  searchKey: "",
  githubToken: "",
  githubRepo: "",
  voiceLang: "tr-TR",
  autoRead: false,
};

const FONT_PX = { sm: 15, md: 16, lg: 17.5 } as const;

const TEXT_SUGGESTIONS = [
  "Merhaba, kimsin sen?",
  "Python ile fibonacci fonksiyonu yaz",
  "Öğrenmek için en iyi yöntemler neler?",
  "React ile bir sayaç bileşeni yap",
];
const TEXT_ICONS = [MessageCircle, Code2, BookOpen, SquareCode];
const IMAGE_SUGGESTIONS = [
  "Sakin bir göl kenarında gün batımı",
  "Minimalist siyah beyaz dağ manzarası",
  "Pastel renklerde soyut dalgalar",
  "Yağmurlu bir şehirde neon ışıklar",
];

export default function App() {
  const [settings, setSettings] = useState<Settings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJSON<Partial<Settings>>("sentez:settings", {}),
  }));
  const [selected, setSelected] = useState<string>(() => loadJSON("sentez:model", "sentez-flow-1"));
  const [effort, setEffort] = useState<Effort>(() => loadJSON<Effort>("sentez:effort", "medium"));
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== "undefined" && window.innerWidth >= 768);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("general");
  const openSettings = (tab: SettingsTab = "general") => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  const { models, status, refresh } = useModels(settings.apiProvider);

  const modelId = useMemo(() => {
    if (models.some((m) => m.id === selected)) return selected;
    return (models.find((m) => !isImageModel(m)) ?? models[0])?.id ?? selected;
  }, [models, selected]);
  const isImage = isImageModel(models.find((m) => m.id === modelId));

  const metaApi = useMeta();
  const [webSearch, setWebSearch] = useState<boolean>(() => loadJSON("sentez:web", false));
  useEffect(() => saveJSON("sentez:web", webSearch), [webSearch]);

  const chat = useChat({
    settings,
    modelId,
    isImage,
    effort,
    webSearch,
    onUsage: metaApi.recordUsage,
    onDone: (id, content) => {
      if (settings.autoRead) speak(id, content, settings.voiceLang);
    },
  });
  const [shareOpen, setShareOpen] = useState(false);
  // Kod paneli
  const [panel, setPanel] = useState<{ msgId: string; file: number } | null>(null);
  /** Panel her sohbette açık tutulur; kodsuz sohbetlerde "Dosyalar" sekmesiyle açılır. Kullanıcı tercihi saklanır. */
  const [panelOn, setPanelOn] = useState<boolean>(() => {
    const saved = loadJSON<boolean | null>("sentez:panelon", null);
    // Mobilde panel tam ekran örtü olduğundan varsayılan kapalı; masaüstünde her sohbette açık.
    return saved ?? window.matchMedia("(min-width: 768px)").matches;
  });
  const [panelWidth, setPanelWidth] = useState<number>(() => loadJSON("sentez:panelw", 580));
  const dismissed = useRef(new Set<string>());

  // Görsel modundan çıkınca dönülecek son metin modeli
  const lastTextModel = useRef<string>("");
  if (!isImage && modelId) lastTextModel.current = modelId;
  const imageModel = models.find((m) => isImageModel(m));
  const setImageMode = (on: boolean) => {
    if (on) {
      if (imageModel) setSelected(imageModel.id);
    } else {
      const back = models.find((m) => m.id === lastTextModel.current) ?? models.find((m) => !isImageModel(m));
      if (back) setSelected(back.id);
    }
  };
  const { active, streams } = chat;
  /** Yalnızca aktif sohbetin yanıtı "yazılıyor" gösterir; diğer sohbetlerin yanıtları arka planda sürer. */
  const activeStreaming = !!(active && streams[active.id]);

  // ── Kod paneli türevleri
  const panelMsg = panel ? active?.messages.find((m) => m.id === panel.msgId) : undefined;
  const panelContent = panelMsg?.content ?? "";
  const panelFiles = useMemo(() => extractCodeBlocks(panelContent), [panelContent]);
  const panelOpen = !!panelMsg && panelFiles.length > 0;
  const lastMsg = active?.messages[active.messages.length - 1];

  const closePanel = useCallback(() => {
    setPanel((p) => {
      if (p) dismissed.current.add(p.msgId);
      return null;
    });
    setPanelOn(false);
    saveJSON("sentez:panelon", false);
  }, []);

  // Sohbet değişince panel açık kalır; kod bağı yeni sohbetin son kod mesajına taşınır, yoksa "Dosyalar" modunda kalır.
  useEffect(() => {
    setPanel(null);
    if (!panelOn || !active) return;
    for (let i = active.messages.length - 1; i >= 0; i--) {
      const m = active.messages[i];
      if (m.role === "assistant" && extractCodeBlocks(m.content).length) {
        setPanel({ msgId: m.id, file: 0 });
        break;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.activeId]);

  // Kod yazılmaya başlayınca dosyayı sağ panelde otomatik aç
  useEffect(() => {
    if (!lastMsg || lastMsg.role !== "assistant" || lastMsg.status !== "streaming") return;
    if (dismissed.current.has(lastMsg.id) || panel?.msgId === lastMsg.id) return;
    const files = extractCodeBlocks(lastMsg.content);
    if (files.length && files[0].code.length > 20) setPanel({ msgId: lastMsg.id, file: 0 });
  }, [lastMsg, panel?.msgId]);

  const codeCtx = useMemo(
    () => ({
      open: (msgId: string, index: number) => {
        dismissed.current.delete(msgId);
        setPanel({ msgId, file: index });
      },
      active: panelOpen && panel ? panel : null,
    }),
    [panel, panelOpen],
  );

  const lastCodeMsg = useMemo(() => {
    if (!active) return undefined;
    for (let i = active.messages.length - 1; i >= 0; i--) {
      const m = active.messages[i];
      if (m.role === "assistant" && m.content.includes("```") && extractCodeBlocks(m.content).length) return m;
    }
    return undefined;
  }, [active]);

  /** Header düğmesi: paneli her sohbette aç/kapat; açılışta sohbette kod varsa son kod mesajına bağlanır. */
  const togglePanel = useCallback(() => {
    if (panelOpen || panelOn) {
      closePanel();
      return;
    }
    setPanelOn(true);
    saveJSON("sentez:panelon", true);
    if (lastCodeMsg) {
      dismissed.current.delete(lastCodeMsg.id);
      setPanel({ msgId: lastCodeMsg.id, file: 0 });
    }
  }, [panelOpen, panelOn, closePanel, lastCodeMsg]);

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    let w = panelWidth;
    const move = (ev: PointerEvent) => {
      w = Math.round(Math.min(Math.max(window.innerWidth - ev.clientX, 340), Math.min(980, window.innerWidth * 0.75)));
      setPanelWidth(w);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.userSelect = "";
      saveJSON("sentez:panelw", w);
    };
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const usageToday = metaApi.usageByDay[dayKey()];

  // Ayarları kaydet
  useEffect(() => saveJSON("sentez:settings", settings), [settings]);
  useEffect(() => saveJSON("sentez:model", selected), [selected]);
  useEffect(() => saveJSON("sentez:effort", effort), [effort]);

  // Yazı boyutu
  useLayoutEffect(() => {
    document.documentElement.style.fontSize = `${FONT_PX[settings.fontSize] ?? 16}px`;
  }, [settings.fontSize]);

  // Tema
  useLayoutEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = settings.theme === "dark" || (settings.theme === "system" && mq.matches);
      document.documentElement.classList.toggle("dark", dark);
    };
    apply();
    if (settings.theme === "system") {
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [settings.theme]);

  useEffect(() => {
    document.title = active ? `${active.title} · Sentez` : "Sentez — Yapay zeka sohbeti";
  }, [active]);

  // Kısayol: Ctrl/Cmd + K
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const isMobile = () => window.innerWidth < 768;

  // Kaydırma
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const [showJump, setShowJump] = useState(false);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  useLayoutEffect(() => {
    if (stickRef.current) scrollToBottom();
  }, [active?.messages, scrollToBottom]);

  useLayoutEffect(() => {
    stickRef.current = true;
    setShowJump(false);
    scrollToBottom();
  }, [chat.activeId, scrollToBottom]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stickRef.current = near;
    setShowJump(!near);
  };

  /** Yapay zeka sohbeti sonlandırdıysa yeni mesaj yazılamaz (önceki mesajı düzenleyince kalkar).
   *  Kilit hem sohbet verisinde hem ayrı depolama anahtarında tutulur; bekçi console'dan silmeyi geri yazar. */
  const ended = isEnded(chat.activeId, active);
  const handleSend = (text: string, atts: Parameters<typeof chat.send>[1]) => {
    if (ended) return;
    stickRef.current = true;
    chat.send(text, atts);
  };

  const composer = (
    <Composer
      key={chat.activeId ?? "new"}
      onSend={handleSend}
      onStop={chat.stop}
      streaming={activeStreaming}
      isImage={isImage}
      models={models}
      selected={modelId}
      onSelect={setSelected}
      effort={effort}
      onEffort={setEffort}
      canGenerateImage={!!imageModel}
      onImageMode={setImageMode}
      enterToSend={settings.enterToSend}
      webSearch={webSearch}
      onWebSearch={setWebSearch}
      voiceLang={settings.voiceLang}
    />
  );

  const empty = !active || active.messages.length === 0;
  const suggestions = isImage ? IMAGE_SUGGESTIONS : TEXT_SUGGESTIONS;
  const name = settings.userName.trim();
  const live = !!resolveApiKey(settings);

  /** Hata bildir: ortam bilgisi önceden dolu GitHub issue formunu açar. */
  const reportBug = () => {
    const body = `**Ne oldu?**\n\n\n**Nasıl tekrar edilir?**\n1. \n\n**Ortam**\n- Tarayıcı: ${navigator.userAgent}\n- Zaman: ${new Date().toISOString()}\n`;
    window.open(
      `https://github.com/AntiPedro/Sentez-site/issues/new?title=${encodeURIComponent("Hata bildirimi")}&body=${encodeURIComponent(body)}`,
      "_blank",
      "noopener",
    );
  };

  return (
    <CodePanelContext.Provider value={codeCtx}>
    <div className="flex h-full overflow-hidden bg-bg text-fg">
      <Sidebar
        userName={settings.userName.trim()}
        onSettings={() => {
          openSettings();
          if (isMobile()) setSidebarOpen(false);
        }}
        open={sidebarOpen}
        convs={chat.convs}
        folders={metaApi.folders}
        activeId={chat.activeId}
        onTogglePin={chat.togglePin}
        onMove={chat.moveToFolder}
        onCreateFolder={metaApi.addFolder}
        onRenameFolder={metaApi.renameFolder}
        onDeleteFolder={(id) => {
          metaApi.deleteFolder(id);
          chat.releaseFolder(id);
        }}
        usageToday={{ msgs: usageToday?.msgs ?? 0, tokens: (usageToday?.tokensIn ?? 0) + (usageToday?.tokensOut ?? 0) }}
        onUsage={() => {
          openSettings("usage");
          if (isMobile()) setSidebarOpen(false);
        }}
        onNew={() => {
          chat.newChat();
          if (isMobile()) setSidebarOpen(false);
        }}
        pendingFolderId={chat.pendingFolderId}
        onNewInFolder={(folderId) => {
          chat.newChat(folderId);
          if (isMobile()) setSidebarOpen(false);
        }}
        onSelect={(id) => {
          chat.selectConversation(id);
          if (isMobile()) setSidebarOpen(false);
        }}
        onSearch={() => {
          setSearchOpen(true);
          if (isMobile()) setSidebarOpen(false);
        }}
        onDelete={chat.deleteConversation}
        onRename={chat.renameConversation}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setSidebarOpen((o) => !o)}
              aria-label="Kenar çubuğunu aç/kapat"
              title="Kenar çubuğu"
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-150 hover:bg-surface",
                sidebarOpen && "md:hidden",
              )}
            >
              <PanelLeft size={19} />
            </button>
            {!sidebarOpen && (
              <div className="animate-fade-in flex items-center gap-2 max-sm:hidden">
                <span className="text-base font-semibold tracking-tight">Sentez</span>
              </div>
            )}
            {active && <span className="truncate text-sm text-muted max-md:hidden">{active.title}</span>}
          </div>
          <div className="flex items-center gap-1">
          <HeaderActions
            chat={active ?? undefined}
            onShare={active?.messages.length ? () => setShareOpen(true) : undefined}
            codeOpen={panelOpen || panelOn}
            onCode={togglePanel}
          />
          {!sidebarOpen && (
            <button
              onClick={() => openSettings()}
              aria-label="Ayarlar"
              title="Ayarlar"
              className="flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-150 hover:bg-surface"
            >
              <SettingsIcon size={18} />
            </button>
          )}
          </div>
        </header>

        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-16">
            <div className="w-full max-w-3xl">
              <div className="animate-fade-up mb-8 flex flex-col items-center text-center">
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                  {name ? `${greeting()}, ${name}` : greeting()}
                </h1>
                <p className="mt-2 text-muted">
                  {isImage
                    ? `${prettyName(modelId)} ile hayal ettiğin görseli anlat.`
                    : "Bugün sana nasıl yardımcı olabilirim?"}
                </p>
              </div>
              <div className="animate-fade-up [animation-delay:90ms]">{composer}</div>
              <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {suggestions.map((s, i) => {
                  const Icon = isImage ? ImageIcon : TEXT_ICONS[i];
                  return (
                    <button
                      key={s}
                      style={{ animationDelay: `${180 + i * 60}ms` }}
                      onClick={() => handleSend(s, [])}
                      className="animate-fade-up flex items-center gap-3 rounded-2xl border border-line px-4 py-3 text-left text-sm transition-colors duration-150 hover:bg-surface"
                    >
                      <Icon size={16} className="shrink-0 text-muted" />
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pb-10 pt-4 sm:px-6">
                {active!.messages.map((m, i) => {
                  const forkKey = i > 0 ? active!.messages[i - 1].id : "root";
                  const fork = active!.forks?.[forkKey];
                  return (
                    <MessageItem
                      key={m.id}
                      message={m}
                      busy={activeStreaming}
                      locked={ended}
                      reasoningOpen={settings.reasoningOpen}
                      onEdit={chat.editAndResend}
                      onRegenerate={chat.regenerate}
                      voiceLang={settings.voiceLang}
                      branch={
                        fork && fork.variants.length > 1
                          ? { index: fork.current, total: fork.variants.length, go: (t) => chat.switchBranch(forkKey, t) }
                          : undefined
                      }
                    />
                  );
                })}
              </div>
            </div>
            <div className="relative shrink-0 px-4 pb-4 sm:px-6">
              <div className="pointer-events-none absolute inset-x-0 -top-10 h-10 bg-gradient-to-t from-bg to-transparent" />
              <button
                onClick={() => {
                  stickRef.current = true;
                  scrollToBottom(true);
                }}
                aria-label="En alta in"
                className={cn(
                  "absolute -top-14 left-1/2 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full border border-line bg-bg shadow-lg transition",
                  showJump ? "opacity-100" : "pointer-events-none opacity-0",
                )}
              >
                <ArrowDown size={16} />
              </button>
              <div className="mx-auto w-full max-w-3xl">
                {ended ? (
                  <div className="animate-fade-up flex flex-col items-center gap-2 rounded-3xl border border-line bg-surface px-5 py-5 text-center">
                    <PauseCircle size={28} className="text-muted" aria-hidden />
                    <p className="text-sm font-medium">Bu sohbet sonlandırıldı</p>
                    <p className="mx-auto max-w-md text-[13px] leading-5 text-muted">
                      {active?.ended?.reason ? <span className="text-fg">{active.ended.reason}. </span> : ""}
                      Bu sohbete yeni mesaj yazamazsın, mesajları düzenleyemez ya da yeniden üretemezsin. İstersen yeni bir sohbet başlatabilirsin.
                    </p>
                    <button
                      onClick={() => chat.newChat()}
                      className="mt-1 inline-flex items-center justify-center rounded-xl bg-ink px-4 py-2 text-sm text-ink-fg transition-opacity hover:opacity-90"
                    >
                      Yeni sohbet
                    </button>
                  </div>
                ) : (
                  composer
                )}
              </div>
              <p className="mt-2 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-[11px] text-muted">
                {live ? (
                  <>
                    Sentez hata yapabilir. Önemli bilgileri kontrol et.
                    <span aria-hidden>·</span>
                  </>
                ) : (
                  <>
                    Demo modu: sahte yanıtlar üretiliyor.
                    <button onClick={() => openSettings("api")} className="underline underline-offset-2 hover:text-fg">
                      API anahtarı ekle
                    </button>
                    <span aria-hidden>·</span>
                  </>
                )}
                <button onClick={reportBug} className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-fg">
                  <Bug size={11} aria-hidden />
                  Hata bildir
                </button>
              </p>
            </div>
          </>
        )}
      </main>

      {(panelOpen || panelOn) && (
        <>
          <div
            onPointerDown={startResize}
            role="separator"
            aria-orientation="vertical"
            aria-label="Paneli yeniden boyutlandır"
            className="hidden w-1 shrink-0 cursor-col-resize bg-line/60 transition-colors hover:bg-fg/30 md:block"
          />
          <aside
            style={{ ["--pw" as string]: `${panelWidth}px` }}
            className="animate-fade-in fixed inset-0 z-50 bg-bg md:static md:z-auto md:w-[var(--pw)] md:min-w-[340px] md:max-w-[75vw] md:shrink-0"
          >
            <CodePanel
              key={panelOpen && panel ? `${panel.msgId}:${panel.file}` : "files"}
              files={panelOpen && panel ? panelFiles : []}
              fileIndex={panel ? Math.min(panel.file, Math.max(panelFiles.length - 1, 0)) : 0}
              onFile={panel ? (i) => setPanel({ msgId: panel.msgId, file: i }) : () => {}}
              streaming={!!(panelOpen && panelMsg && panelMsg.status === "streaming" && hasOpenFence(panelContent))}
              onClose={closePanel}
            />
          </aside>
        </>
      )}

      {searchOpen && (
        <SearchModal
          convs={chat.convs}
          folders={metaApi.folders}
          onClose={() => setSearchOpen(false)}
          onSelect={(id) => {
            chat.selectConversation(id);
            setSearchOpen(false);
          }}
        />
      )}
      {settingsOpen && (
        <Suspense fallback={null}>
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          convs={chat.convs}
          models={models}
          modelStatus={status}
          onRefreshModels={refresh}
          initialTab={settingsTab}
          ext={{ metaApi }}
          onClearAll={chat.clearAll}
          onClose={() => setSettingsOpen(false)}
        />
        </Suspense>
      )}
      {shareOpen && active && (
        <ShareModal
          conv={active}
          onClose={() => setShareOpen(false)}
        />
      )}
      <AgentRunnerHost />
    </div>
    </CodePanelContext.Provider>
  );
}
