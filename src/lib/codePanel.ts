import { createContext } from "react";

/** Mesajdaki kod dosyasından sağ paneli açmak için. */
export type CodePanelCtx = {
  open: (msgId: string, index: number) => void;
  /** Şu an panelde açık olan dosya */
  active: { msgId: string; file: number } | null;
};
export const CodePanelContext = createContext<CodePanelCtx | null>(null);
