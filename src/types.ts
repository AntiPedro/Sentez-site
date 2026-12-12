export type Attachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
  dataUrl?: string;
};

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
};

export type Conversation = {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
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
};
