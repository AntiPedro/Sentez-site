import { createContext } from "react";

/** Mesajdaki kod bloğundan yan paneli açmak için. */
export const CodePanelContext = createContext<{ open: (msgId: string, index: number) => void } | null>(null);
