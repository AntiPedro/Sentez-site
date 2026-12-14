import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, BookOpen, Code2, Image as ImageIcon, MessageCircle, PanelLeft, Settings as SettingsIcon, SquareCode } from "lucide-react";
import type { Effort, Settings } from "./types";
import { greeting, loadJSON, saveJSON } from "./lib/utils";
import { useModels } from "./lib/useModels";
import { useChat } from "./lib/useChat";
import { isImageModel, prettyName } from "./lib/models";
import { HeaderActions } from "./components/HeaderActions";
import { Sidebar } from "./components/Sidebar";
import { CodePanel } from "./components/CodePanel";
import { ShareModal } from "./components/ShareModal";
import { AuthModal } from "./components/AuthModal";
import { CodePanelContext } from "./lib/codePanel";
import { extractCodeBlocks } from "./lib/codeBlocks";
import { useAuth } from "./lib/useAuth";
import { useMeta, dayKey } from "./lib/useMeta";
import { useSync } from "./lib/useSync";
import { speak } from "./lib/speech";
import { Composer } from "./components/Composer";
import { MessageItem } from "./components/MessageItem";
import { SearchModal } from "./components/SearchModal";
import type { SettingsTab } from "./components/SettingsModal";

const SettingsModal = lazy(() => import("./components/SettingsModal").then((m) => ({ default: m.SettingsModal })));
import { resolveApiKey } from "./lib/api";
import { cn } from "./utils/cn";

const DEFAULT_SETTINGS: Settings = {
  theme: "light",
  userName: "",
  speed: "normal",
  reasoningOpen: false,
  apiKey: "",
  systemPrompt: "",
  fontSize: "md",
  enterToSend: true,
  memoryEnabled: true,
  searchKey: "",
  voiceLang: "tr-TR",
  autoRead: false,
  autoOpenCode: true,
  supabaseUrl: "",
  supabaseKey: "",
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

  const { models, status, refresh } = useModels();

  const modelId = useMemo(() => {
    if (models.some((m) => m.id === selected)) return selected;
    return (models.find((m) => !isImageModel(m)) ?? models[0])?.id ?? selected;
  }, [models, selected]);
  const isImage = isImageModel(models.find((m) => m.id === modelId));

  const auth = useAuth(settings);
  const metaApi = useMeta();
  const [webSearch, setWebSearch] = useState<boolean>(() => loadJSON("sentez:web", false));
  useEffect(() => saveJSON("sentez:web", webSearch), [webSearch]);
  const memoryTexts = useMemo(() => metaApi.memories.map((m) => m.text), [metaApi.memories]);

  const chat = useChat({
    settings,
    modelId,
    isImage,
    effort,
    webSearch,
    memories: memoryTexts,
    addMemory: metaApi.addMemory,
    onUsage: metaApi.recordUsage,
    onDone: (id, content) => {
      if (settings.autoRead) speak(id, content, settings.voiceLang);
    },
  });
  const sync = useSync({
    client: auth.client,
    userId: auth.user?.id ?? null,
    convs: chat.convs,
    setConvs: chat.setConvs,
    streamingConvId: chat.streaming?.convId ?? null,
    meta: metaApi.meta,
    setMeta: metaApi.setMeta,
    device: metaApi.device,
  });
  const [authOpen, setAuthOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  useEffect(() => {
    if (auth.user) setAuthOpen(false);
  }, [auth.user]);

  // Kod paneli
  const [panel, setPanel] = useState<{ msgId: string; file: number } | null>(null);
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
  const { active, streaming } = chat;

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
  }, []);

  useEffect(() => setPanel(null), [chat.activeId]);

  // Site/HTML kodu yazılmaya başlayınca paneli otomatik aç
  useEffect(() => {
    if (!settings.autoOpenCode || !lastMsg || lastMsg.role !== "assistant" || lastMsg.status !== "streaming") return;
    if (dismissed.current.has(lastMsg.id) || panel?.msgId === lastMsg.id) return;
    const files = extractCodeBlocks(lastMsg.content);
    const i = files.findIndex((f) => (f.lang === "html" || f.lang === "svg" || /^\s*<!doctype html/i.test(f.code)) && f.code.length > 60);
    if (i >= 0) setPanel({ msgId: lastMsg.id, file: i });
  }, [lastMsg, settings.autoOpenCode, panel?.msgId]);

  const codeCtx = useMemo(
    () => ({
      open: (msgId: string, index: number) => {
        dismissed.current.delete(msgId);
        setPanel({ msgId, file: index });
      },
    }),
    [],
  );

  const lastCodeMsg = useMemo(() => {
    if (!active) return undefined;
    for (let i = active.messages.length - 1; i >= 0; i--) {
      const m = active.messages[i];
      if (m.role === "assistant" && m.content.includes("```") && extractCodeBlocks(m.content).length) return m;
    }
    return undefined;
  }, [active]);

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

  const handleSend = (text: string, atts: Parameters<typeof chat.send>[1]) => {
    stickRef.current = true;
    chat.send(text, atts);
  };

  const composer = (
    <Composer
      key={chat.activeId ?? "new"}
      onSend={handleSend}
      onStop={chat.stop}
      streaming={!!streaming}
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
        account={{
          email: auth.user?.email ?? null,
          configured: auth.configured,
          status: sync.status,
          onClick: () => {
            if (isMobile()) setSidebarOpen(false);
            if (!auth.user && auth.configured) setAuthOpen(true);
            else openSettings("account");
          },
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
            codeOpen={panelOpen}
            onCode={
              lastCodeMsg || panelOpen
                ? () => {
                    if (panelOpen) closePanel();
                    else if (lastCodeMsg) {
                      dismissed.current.delete(lastCodeMsg.id);
                      setPanel({ msgId: lastCodeMsg.id, file: 0 });
                    }
                  }
                : undefined
            }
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
                      busy={!!streaming}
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
              <div className="mx-auto w-full max-w-3xl">{composer}</div>
              <p className="mt-2 text-center text-[11px] text-muted">
                {live ? (
                  "Sentez hata yapabilir. Önemli bilgileri kontrol et."
                ) : (
                  <>
                    Demo modu: sahte yanıtlar üretiliyor.{" "}
                    <button onClick={() => openSettings("api")} className="underline underline-offset-2 hover:text-fg">
                      API anahtarı ekle
                    </button>
                  </>
                )}
              </p>
            </div>
          </>
        )}
      </main>

      {panelOpen && panel && (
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
              key={panel.msgId}
              files={panelFiles}
              fileIndex={Math.min(panel.file, panelFiles.length - 1)}
              onFile={(i) => setPanel({ msgId: panel.msgId, file: i })}
              streaming={panelMsg?.status === "streaming"}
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
          ext={{
            auth,
            sync,
            metaApi,
            onOpenAuth: () => {
              setSettingsOpen(false);
              setAuthOpen(true);
            },
          }}
          onClearAll={chat.clearAll}
          onClose={() => setSettingsOpen(false)}
        />
        </Suspense>
      )}
      {shareOpen && active && (
        <ShareModal
          conv={active}
          auth={auth}
          onShareId={(shareId) => chat.patchConv(active.id, { shareId })}
          onClose={() => setShareOpen(false)}
        />
      )}
      {authOpen && <AuthModal auth={auth} onClose={() => setAuthOpen(false)} onSetup={() => openSettings("account")} />}
    </div>
    </CodePanelContext.Provider>
  );
}
