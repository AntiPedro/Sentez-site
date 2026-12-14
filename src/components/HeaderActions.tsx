import { Download } from "lucide-react";
import type { Conversation } from "../types";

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

export function HeaderActions({ chat }: { chat?: Conversation }) {
  if (!chat?.messages.length) return null;
  return (
    <button onClick={() => download(chat)} aria-label="Sohbeti indir" title="Sohbeti indir" className={BUTTON}>
      <Download size={18} />
    </button>
  );
}
