import { createContext } from "react";

/** Kod dosyalarını sağ yan panelde açmak için. */
export const CodePanelContext = createContext<{
  open: (msgId: string, index: number) => void;
  /** Şu an panelde açık olan dosya */
  active: { msgId: string; file: number } | null;
} | null>(null);
