export type Attachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
  dataUrl?: string;
  /** Belgeden çıkarılan metin (belgeden soru sorma için) */
  text?: string;
  /** Metin kırpıldıysa true */
  truncated?: boolean;
};

export type PlanItem = { text: string; done: boolean };
export type AgentStep = { label: string; /** aracın adı (bash, files, zip…) */ tool?: string; status: "run" | "ok" | "err"; /** plan aracı: ilerleme listesi */ plan?: PlanItem[]; /** çalıştırılan komut/argümanlar (açılır ayrıntı) */ input?: string; /** aracın döndürdüğü çıktı (açılır ayrıntı) */ output?: string; /** bu adımı üreten düşünme süreci (tur bazlı) */ reasoning?: string; /** araç çağrılmadan önce yazılan kısa anons cümlesi */ note?: string };
export type AgentFile = { name: string; url: string };

export type Source = { title: string; url: string; snippet: string };

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  image?: string;
  model?: string;
  attachments?: Attachment[];
  createdAt: number;
  status?: "streaming" | "done" | "stopped" | "error";
  error?: string;
  /** Web aramasından gelen kaynaklar */
  sources?: Source[];
  /** Web'de aranıyor… */
  searching?: boolean;
  /** Ajan araç adımları */
  steps?: AgentStep[];
  /** Yapay zeka bu mesajla sohbeti sonlandırdı (küfür/taciz, rol yapma sonu, kullanıcı isteği). Mesaj düzenlenir/yeniden üretilirse kalkar. */
  endsChat?: { reason: string };
  /** Ajanın ürettiği indirilebilir dosyalar (blob; yeniden yüklemede kaybolur) */
  files?: AgentFile[];
};

/** Cevap dalları: bir noktadan sonraki alternatif mesaj dizileri */
export type Fork = { variants: Message[][]; current: number };

export type Folder = { id: string; name: string; createdAt: number; updatedAt: number };
export type UsageDay = { msgs: number; tokensIn: number; tokensOut: number; images: number };

export type Conversation = {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
  pinned?: boolean;
  folderId?: string | null;
  /** Anahtar: dalın başladığı yerden önceki mesajın kimliği ("root" = en baştan) */
  forks?: Record<string, Fork>;
  /** Yapay zeka sohbeti kalıcı olarak sonlandırdı: yazma, düzenleme, yeniden üretme, silme ve dal geçişi kapalı. */
  ended?: { reason: string; at: number };
};

export type ApiModel = {
  id: string;
  object?: string;
  owned_by?: string;
  type?: string;
};

export type Effort = "low" | "medium" | "high";

export type ThemeMode = "light" | "dark" | "system";

export type Settings = {
  theme: ThemeMode;
  userName: string;
  speed: "slow" | "normal" | "fast";
  reasoningOpen: boolean;
  /** Sentez API anahtarı (yalnızca bu tarayıcıda saklanır). Boşsa demo mod. */
  apiKey: string;
  /** API altyapısı: "nvidia" = NVIDIA NIM (build.nvidia.com), "sentez" = Sentez API */
  apiProvider: "nvidia" | "sentez";
  /** NVIDIA NIM anahtarı (nvapi-…; yalnızca bu tarayıcıda saklanır) */
  nimKey: string;
  /** Her sohbete eklenen özel talimatlar */
  systemPrompt: string;
  fontSize: "sm" | "md" | "lg";
  /** true: Enter gönderir, Shift+Enter alt satır. false: Ctrl/Cmd+Enter gönderir */
  enterToSend: boolean;
  /** Tavily API anahtarı (isteğe bağlı). Boşsa Vikipedi ile aranır. */
  searchKey: string;
  /** GitHub kişisel erişim token'ı (yalnızca bu tarayıcıda saklanır) */
  githubToken: string;
  /** Ajanın varsayılan reposu: sahip/ad */
  githubRepo: string;
  /** Sesli giriş ve okuma dili */
  voiceLang: string;
  /** Yanıtı otomatik sesli oku */
  autoRead: boolean;
};
