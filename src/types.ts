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
};

/** Cevap dalları: bir noktadan sonraki alternatif mesaj dizileri */
export type Fork = { variants: Message[][]; current: number };

export type Folder = { id: string; name: string; createdAt: number; updatedAt: number };
export type Memory = { id: string; text: string; createdAt: number; updatedAt: number };
export type UsageDay = { msgs: number; tokensIn: number; tokensOut: number; images: number };

export type Conversation = {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
  pinned?: boolean;
  folderId?: string | null;
  /** Paylaşım bağlantısı (Supabase) kimliği */
  shareId?: string;
  /** Anahtar: dalın başladığı yerden önceki mesajın kimliği ("root" = en baştan) */
  forks?: Record<string, Fork>;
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
  /** Her sohbete eklenen özel talimatlar */
  systemPrompt: string;
  fontSize: "sm" | "md" | "lg";
  /** true: Enter gönderir, Shift+Enter alt satır. false: Ctrl/Cmd+Enter gönderir */
  enterToSend: boolean;
  /** Hafıza: kullanıcı hakkında kalıcı bilgileri hatırla */
  memoryEnabled: boolean;
  /** Tavily API anahtarı (isteğe bağlı). Boşsa Vikipedi ile aranır. */
  searchKey: string;
  /** Sesli giriş ve okuma dili */
  voiceLang: string;
  /** Yanıtı otomatik sesli oku */
  autoRead: boolean;
  /** Kod yazılınca yan paneli otomatik aç */
  autoOpenCode: boolean;
  /** Supabase (env yoksa buradan) */
  supabaseUrl: string;
  supabaseKey: string;
};
