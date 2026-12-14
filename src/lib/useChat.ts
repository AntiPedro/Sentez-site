import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Attachment, Conversation, Effort, Message, Settings } from "../types";
import { loadJSON, saveJSON, uid } from "./utils";
import { buildReply } from "./mock";
import type { ErrorCode } from "./errors";
import { ApiError, buildChatMessages, generateImage, resolveApiKey, streamChat } from "./api";
import { modelThinks } from "./models";
import { makeTitle, UNTITLED } from "./title";
import { withPlugins } from "./plugins";

const KEY = "sentez:conversations";
const ACTIVE_KEY = "sentez:active";

function loadConvs(): Conversation[] {
  const list = loadJSON<Conversation[]>(KEY, []);
  if (!Array.isArray(list)) return [];
  return list.map((c) => ({
    ...c,
    messages: (c.messages ?? []).map((m) =>
      m.status === "streaming" ? { ...m, status: "stopped" as const } : m,
    ),
  }));
}

const SPEED = { slow: 1.7, normal: 1, fast: 0.45 } as const;

type Streaming = { convId: string; msgId: string } | null;

export function useChat(opts: {
  settings: Settings;
  modelId: string;
  isImage: boolean;
  effort: Effort;
}) {
  const [convs, setConvs] = useState<Conversation[]>(loadConvs);
  const [activeId, setActiveId] = useState<string | null>(() => {
    const id = loadJSON<string | null>(ACTIVE_KEY, null);
    return id;
  });
  const [streaming, setStreaming] = useState<Streaming>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  // Aktif sohbet silinmişse boş ekrana dön
  const active = useMemo(() => convs.find((c) => c.id === activeId) ?? null, [convs, activeId]);

  // Kalıcı kayıt (debounce)
  useEffect(() => {
    const t = setTimeout(() => saveJSON(KEY, convs), 350);
    return () => clearTimeout(t);
  }, [convs]);
  useEffect(() => {
    saveJSON(ACTIVE_KEY, activeId);
  }, [activeId]);

  const patchMessage = useCallback((convId: string, msgId: string, patch: Partial<Message>) => {
    setConvs((prev) =>
      prev.map((c) =>
        c.id !== convId
          ? c
          : { ...c, messages: c.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)) },
      ),
    );
  }, []);

  const stop = useCallback(() => {
    cancelRef.current?.();
  }, []);

  /** Asistan mesajını hazır bir hata koduyla ekler. Gerçek API bağlandığında da aynı yol kullanılır. */
  const failWith = useCallback((convId: string, msgId: string, model: string, code: ErrorCode) => {
    const msg: Message = {
      id: msgId,
      role: "assistant",
      content: "",
      model,
      createdAt: Date.now(),
      status: "error",
      error: code,
    };
    setConvs((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, messages: [...c.messages, msg], updatedAt: Date.now() } : c)),
    );
    setStreaming((s) => (s && s.msgId === msgId ? null : s));
  }, []);

  /** Gerçek Sentez API'sine istek atar (sohbet: SSE akışı, görsel: images/generations). */
  const runLive = useCallback(
    (convId: string, history: Message[], key: string) => {
      const { modelId, isImage, settings, effort } = optsRef.current;
      const msgId = uid();
      const msg: Message = {
        id: msgId,
        role: "assistant",
        content: "",
        model: modelId,
        createdAt: Date.now(),
        status: "streaming",
      };
      setConvs((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, messages: [...c.messages, msg], updatedAt: Date.now() } : c)),
      );
      setStreaming({ convId, msgId });

      const ctrl = new AbortController();
      let rText = "";
      let cText = "";
      let finished = false;
      let flushTimer: ReturnType<typeof setTimeout> | undefined;

      const flush = () => {
        flushTimer = undefined;
        if (finished) return;
        patchMessage(convId, msgId, { content: cText, reasoning: rText || undefined });
      };
      const schedule = () => {
        if (!flushTimer) flushTimer = setTimeout(flush, 40);
      };
      const end = (patch: Partial<Message>) => {
        if (finished) return;
        finished = true;
        clearTimeout(flushTimer);
        patchMessage(convId, msgId, { content: cText, reasoning: rText || undefined, ...patch });
        setStreaming((s) => (s && s.msgId === msgId ? null : s));
        if (cancelRef.current === cancel) cancelRef.current = null;
      };
      const cancel = () => {
        ctrl.abort();
        end({ status: "stopped" });
      };
      cancelRef.current = cancel;

      const fail = (e: unknown) => {
        if (ctrl.signal.aborted) return;
        const code: ErrorCode = e instanceof ApiError ? e.code : "unknown";
        end({ status: "error", error: code });
      };

      if (isImage) {
        const prompt = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
        generateImage({ key, model: modelId, prompt, signal: ctrl.signal })
          .then((image) => end({ status: "done", image }))
          .catch(fail);
      } else {
        streamChat({
          key,
          model: modelId,
          messages: buildChatMessages(history, withPlugins(settings.systemPrompt, settings.plugins), settings.userName),
          effort,
          thinks: modelThinks(modelId),
          signal: ctrl.signal,
          onReasoning: (t) => {
            rText += t;
            schedule();
          },
          onContent: (t) => {
            cText += t;
            schedule();
          },
        })
          .then(() => end({ status: cText || rText ? "done" : "error", ...(cText || rText ? {} : { error: "unknown" }) }))
          .catch(fail);
      }
    },
    [patchMessage],
  );

  /** Asistan yanıtını üretir: API anahtarı varsa gerçek API, yoksa demo (mock) yanıt. */
  const runAssistant = useCallback(
    (convId: string, history: Message[]) => {
      cancelRef.current?.();
      const { modelId, isImage, settings, effort } = optsRef.current;
      const key = resolveApiKey(settings);
      if (key) {
        runLive(convId, history, key);
        return;
      }
      const lastUser = [...history].reverse().find((m) => m.role === "user");
      const prompt = lastUser?.content ?? "";
      const attachments = lastUser?.attachments ?? [];
      const msgId = uid();
      let reply: ReturnType<typeof buildReply>;
      try {
        reply = buildReply({ prompt, attachments, modelId, isImage, userName: settings.userName, effort });
      } catch {
        failWith(convId, msgId, modelId, isImage ? "image_failed" : "unknown");
        return;
      }
      const msg: Message = {
        id: msgId,
        role: "assistant",
        content: "",
        reasoning: reply.reasoning ? "" : undefined,
        model: modelId,
        createdAt: Date.now(),
        status: "streaming",
      };
      setConvs((prev) =>
        prev.map((c) =>
          c.id === convId ? { ...c, messages: [...c.messages, msg], updatedAt: Date.now() } : c,
        ),
      );
      setStreaming({ convId, msgId });

      const factor = isImage ? 0.6 : SPEED[settings.speed];
      const rTokens = reply.reasoning?.match(/\S+\s*|\s+/g) ?? [];
      const cTokens = reply.content.match(/\S+\s*|\s+/g) ?? [];
      let ri = 0;
      let ci = 0;
      let rText = "";
      let cText = "";
      let timer: ReturnType<typeof setTimeout> | undefined;
      let finished = false;

      const finish = (status: "done" | "stopped") => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        patchMessage(convId, msgId, {
          status,
          reasoning: reply.reasoning ? rText : undefined,
          content: cText,
          ...(status === "done" && reply.image ? { image: reply.image } : {}),
        });
        setStreaming((s) => (s && s.msgId === msgId ? null : s));
        if (cancelRef.current === cancel) cancelRef.current = null;
      };

      const cancel = () => finish("stopped");
      cancelRef.current = cancel;

      const tick = () => {
        if (finished) return;
        if (ri < rTokens.length) {
          const n = 2 + Math.floor(Math.random() * 3);
          rText += rTokens.slice(ri, ri + n).join("");
          ri += n;
          patchMessage(convId, msgId, { reasoning: rText });
          timer = setTimeout(tick, 22 * factor);
        } else if (ci < cTokens.length) {
          const n = 1 + Math.floor(Math.random() * 3);
          cText += cTokens.slice(ci, ci + n).join("");
          ci += n;
          patchMessage(convId, msgId, { content: cText });
          timer = setTimeout(tick, 32 * factor);
        } else {
          finish("done");
        }
      };

      const startDelay = (reply.reasoning ? 450 : 700) * (isImage ? 1 : { low: 0.6, medium: 1, high: 1.6 }[effort]);
      timer = setTimeout(tick, startDelay * factor);
    },
    [patchMessage, failWith, runLive],
  );

  const newChat = useCallback(() => {
    setActiveId(null);
  }, []);

  const send = useCallback(
    (text: string, attachments: Attachment[] = []) => {
      const content = text.trim();
      if (!content && attachments.length === 0) return;
      cancelRef.current?.();
      const userMsg: Message = {
        id: uid(),
        role: "user",
        content,
        attachments: attachments.length ? attachments : undefined,
        createdAt: Date.now(),
        status: "done",
      };
      const now = Date.now();
      let convId = activeId && convs.some((c) => c.id === activeId) ? activeId : null;
      if (!convId) {
        convId = uid();
        const title = makeTitle(content || attachments[0]?.name || "") ?? UNTITLED;
        const conv: Conversation = {
          id: convId,
          title,
          messages: [userMsg],
          createdAt: now,
          updatedAt: now,
        };
        setConvs((prev) => [conv, ...prev]);
        setActiveId(convId);
      } else {
        const id = convId;
        setConvs((prev) =>
          prev.map((c) =>
            c.id === id
              ? {
                  ...c,
                  // Konu belli olunca başlığı güncelle; elle verilen adlara dokunma.
                  title: c.title === UNTITLED ? (makeTitle(content) ?? UNTITLED) : c.title,
                  messages: [...c.messages, userMsg],
                  updatedAt: now,
                }
              : c,
          ),
        );
      }
      const prior = convs.find((c) => c.id === convId)?.messages ?? [];
      runAssistant(convId, [...prior, userMsg]);
    },
    [activeId, convs, runAssistant],
  );

  /** Bir asistan mesajını yeniden üretir. */
  const regenerate = useCallback(
    (msgId: string) => {
      if (!active) return;
      const idx = active.messages.findIndex((m) => m.id === msgId);
      if (idx < 1) return;
      let u = idx - 1;
      while (u >= 0 && active.messages[u].role !== "user") u--;
      if (u < 0) return;
      cancelRef.current?.();
      const convId = active.id;
      setConvs((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, messages: c.messages.slice(0, u + 1) } : c)),
      );
      runAssistant(convId, active.messages.slice(0, u + 1));
    },
    [active, runAssistant],
  );

  /** Kullanıcı mesajını düzenleyip bu noktadan yeniden gönderir. */
  const editAndResend = useCallback(
    (msgId: string, text: string) => {
      if (!active) return;
      const idx = active.messages.findIndex((m) => m.id === msgId);
      if (idx < 0) return;
      const content = text.trim();
      if (!content) return;
      cancelRef.current?.();
      const convId = active.id;
      const original = active.messages[idx];
      setConvs((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                title: idx === 0 ? (makeTitle(content) ?? UNTITLED) : c.title,
                messages: [...c.messages.slice(0, idx), { ...original, content }],
                updatedAt: Date.now(),
              }
            : c,
        ),
      );
      runAssistant(convId, [...active.messages.slice(0, idx), { ...original, content }]);
    },
    [active, runAssistant],
  );

  const deleteMessage = useCallback(
    (msgId: string) => {
      if (!active) return;
      if (streaming?.msgId === msgId) cancelRef.current?.();
      const convId = active.id;
      setConvs((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, messages: c.messages.filter((m) => m.id !== msgId) } : c)),
      );
    },
    [active, streaming],
  );

  const deleteConversation = useCallback(
    (id: string) => {
      if (streaming?.convId === id) cancelRef.current?.();
      setConvs((prev) => prev.filter((c) => c.id !== id));
      setActiveId((cur) => (cur === id ? null : cur));
    },
    [streaming],
  );

  const renameConversation = useCallback((id: string, title: string) => {
    const t = title.trim();
    if (!t) return;
    setConvs((prev) => prev.map((c) => (c.id === id ? { ...c, title: t.slice(0, 80) } : c)));
  }, []);

  const clearAll = useCallback(() => {
    cancelRef.current?.();
    setConvs([]);
    setActiveId(null);
  }, []);

  const selectConversation = useCallback((id: string) => setActiveId(id), []);

  return {
    convs,
    active,
    activeId: active?.id ?? null,
    streaming,
    send,
    stop,
    newChat,
    regenerate,
    editAndResend,
    deleteMessage,
    deleteConversation,
    renameConversation,
    clearAll,
    selectConversation,
  };
}
