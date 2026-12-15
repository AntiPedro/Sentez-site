import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Attachment, Conversation, Effort, Message, Settings, Source, UsageDay } from "../types";
import { abuseStrikes } from "./abuse";
import { loadJSON, saveJSON, trySaveJSON, uid } from "./utils";
import { buildReply } from "./mock";
import type { ErrorCode } from "./errors";
import { ApiError, buildChatMessages, generateImage, resolveApiKey, streamChat } from "./api";
import { modelThinks } from "./models";
import { makeTitle, UNTITLED } from "./title";
import { webSearch } from "./webSearch";
import { runAgent } from "./agent";

const KEY = "sentez:conversations";
const ACTIVE_KEY = "sentez:active";

function loadConvs(): Conversation[] {
  const list = loadJSON<Conversation[]>(KEY, []);
  if (!Array.isArray(list)) return [];
  const locks = loadJSON<Record<string, { reason: string; at: number }>>("sentez:ended", {});
  return list.map((c) => ({
    ...c,
    ...(locks[c.id] && !c.ended ? { ended: locks[c.id] } : {}),
    messages: (c.messages ?? []).map((m) => {
      const x = m.files ? { ...m, files: undefined } : m;
      return x.status === "streaming" ? { ...x, status: "stopped" as const } : x;
    }),
  }));
}


const ENDED_KEY = "sentez:ended";
/** Kilitli sohbet kimlikleri ayrı bir anahtarda da tutulur; sohbet verisi elle bozulsa bile kilit yeniden uygulanır. */
const endedIds = (): Record<string, { reason: string; at: number }> => loadJSON(ENDED_KEY, {});
const lockConv = (id: string, e: { reason: string; at: number }) => saveJSON(ENDED_KEY, { ...endedIds(), [id]: e });
const isEnded = (id: string | null | undefined, c?: Conversation | null) => !!(id && (c?.ended || endedIds()[id]));

const estTokens = (chars: number) => Math.ceil(chars / 3.6);

function messageChars(msgs: { content: string | { type: string; text?: string }[] }[]): number {
  let n = 0;
  for (const m of msgs) {
    if (typeof m.content === "string") n += m.content.length;
    else for (const p of m.content) n += p.text?.length ?? 0;
  }
  return n;
}

/** Bir noktadan sonrasını "dal" olarak saklayıp sohbeti o noktaya keser. */
function forkAt(c: Conversation, i: number): Conversation {
  const tail = c.messages.slice(i);
  const trivial = tail.every((m) => m.status === "error" || (!m.content && !m.image && !m.attachments?.length));
  const messages = c.messages.slice(0, i);
  if (trivial) return { ...c, messages };
  const key = i > 0 ? c.messages[i - 1].id : "root";
  const forks = { ...(c.forks ?? {}) };
  const f = forks[key];
  if (!f) forks[key] = { variants: [tail, []], current: 1 };
  else {
    const variants = f.variants.slice();
    variants[f.current] = tail;
    variants.push([]);
    forks[key] = { variants, current: variants.length - 1 };
  }
  return { ...c, messages, forks };
}

const SPEED = { slow: 1.7, normal: 1, fast: 0.45 } as const;

type Streaming = { convId: string; msgId: string } | null;

export function useChat(opts: {
  settings: Settings;
  modelId: string;
  isImage: boolean;
  effort: Effort;
  webSearch: boolean;
  onUsage: (u: Partial<UsageDay>) => void;
  onDone?: (id: string, content: string) => void;
}) {
  const [convs, setConvs] = useState<Conversation[]>(loadConvs);
  const [activeId, setActiveId] = useState<string | null>(() => {
    const id = loadJSON<string | null>(ACTIVE_KEY, null);
    return id;
  });
  const [streaming, setStreaming] = useState<Streaming>(null);
  /** Klasörün "+" düğmesiyle açılan yeni sohbetin gireceği klasör */
  const [pendingFolderId, setPendingFolderId] = useState<string | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  // Aktif sohbet silinmişse boş ekrana dön
  const active = useMemo(() => convs.find((c) => c.id === activeId) ?? null, [convs, activeId]);

  // Kalıcı kayıt (debounce)
  useEffect(() => {
    const t = setTimeout(() => {
      if (trySaveJSON(KEY, convs)) return;
      // Depolama dolduysa: eski mesajlardaki büyük verileri (görsel, belge metni) atıp tekrar dene.
      const slim = convs.map((c) => ({
        ...c,
        messages: c.messages.map((m, i) =>
          i >= c.messages.length - 2
            ? m
            : { ...m, image: undefined, attachments: m.attachments?.map((a) => ({ ...a, dataUrl: undefined, text: undefined })), steps: m.steps?.map((st) => ({ ...st, input: undefined, output: undefined })) },
        ),
        forks: undefined,
      }));
      saveJSON(KEY, slim);
    }, 350);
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
          : {
              ...c,
              messages: c.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)),
              ...(patch.status && patch.status !== "streaming" ? { updatedAt: Date.now() } : {}),
            },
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
      const { modelId, isImage, settings, effort, webSearch: wantWeb, onUsage, onDone } = optsRef.current;
      // Araçlar (web, dosya, sandbox, GitHub…) ayrı bir mod değil: görsel dışındaki her sohbette model için hazırdır.
      const doAgent = !isImage;
      const doSearch = wantWeb && !isImage;
      const query = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
      const msgId = uid();
      const msg: Message = {
        id: msgId,
        role: "assistant",
        content: "",
        model: modelId,
        createdAt: Date.now(),
        status: "streaming",
        searching: doSearch && !!query.trim() ? true : undefined,
      };
      setConvs((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, messages: [...c.messages, msg], updatedAt: Date.now() } : c)),
      );
      setStreaming({ convId, msgId });

      const ctrl = new AbortController();
      let rText = "";
      let cText = "";
      let inChars = 0;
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
        const content = cText;
        patchMessage(convId, msgId, { content, reasoning: rText || undefined, searching: undefined, ...patch });
        if (patch.status === "done") {
          onUsage({
            msgs: 1,
            tokensIn: estTokens(inChars || query.length),
            tokensOut: estTokens(cText.length + rText.length),
            images: isImage ? 1 : 0,
          });
          onDone?.(msgId, content);
        }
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
        generateImage({ key, model: modelId, prompt: query, signal: ctrl.signal })
          .then((image) => end({ status: "done", image }))
          .catch(fail);
        return;
      }

      const go = async () => {
        let sources: Source[] | undefined;
        if (doSearch && query.trim()) {
          try {
            sources = await webSearch(query, settings.searchKey, ctrl.signal);
          } catch {
            if (ctrl.signal.aborted) return;
            sources = [];
          }
          if (ctrl.signal.aborted) return;
          patchMessage(convId, msgId, { searching: undefined, sources: sources.length ? sources : undefined });
        }
        const messages = buildChatMessages(history, {
          systemPrompt: settings.systemPrompt,
          userName: settings.userName,
          sources,
        });
        inChars = messageChars(messages);
        if (doAgent) {
          const atts = history.flatMap((m) => m.attachments ?? []);
          const files: { name: string; url: string }[] = [];
          let endReason = "";
          const applyEnd = (reason: string) => {
            endReason = reason;
            const e = { reason, at: Date.now() };
            lockConv(convId, e);
            setConvs((prev) => prev.map((c) => (c.id === convId ? { ...c, ended: e } : c)));
            patchMessage(convId, msgId, { endsChat: { reason } });
          };
          const text = await runAgent({
            key,
            model: modelId,
            messages,
            abuseStrikes: abuseStrikes(history),
            effort,
            thinks: modelThinks(modelId),
            signal: ctrl.signal,
            settings,
            attachments: atts,
            onReasoning: (t) => {
              rText += t;
              schedule();
            },
            onText: (t) => {
              cText = t;
              schedule();
            },
            onSteps: (steps) => patchMessage(convId, msgId, { steps }),
            onEnd: (reason) => applyEnd(reason),
            onFile: (f) => {
              files.push(f);
              patchMessage(convId, msgId, { files: files.slice() });
            },
          });
          cText = text;
          // Model aracı çağırmasa bile: ısrarlı küfürde (3+) ya da "sonlandırıyorum" deyip 2+ küfür varsa kilidi koddan uygula.
          if (!endReason && !ctrl.signal.aborted) {
            const strikes = abuseStrikes(history);
            const claimsEnd = /sonland[ıi]r[ıi]yorum|sohbeti (bitir|kapat)|konuşmayı (bitir|kapat)/i.test(cText);
            if (strikes >= 3 || (strikes >= 2 && claimsEnd)) applyEnd("Tekrarlanan küfür ve hakaret");
          }
          const ok = !!(cText || rText || endReason);
          end({ status: ok ? "done" : "error", ...(ok ? {} : { error: "unknown" }), ...(endReason ? { endsChat: { reason: endReason } } : {}) });
          return;
        }
        await streamChat({
          key,
          model: modelId,
          messages,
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
        });
        end({ status: cText || rText ? "done" : "error", ...(cText || rText ? {} : { error: "unknown" }) });
      };
      go().catch(fail);
    },
    [patchMessage],
  );

  /** Asistan yanıtını üretir: API anahtarı varsa gerçek API, yoksa demo (mock) yanıt. */
  const runAssistant = useCallback(
    (convId: string, history: Message[]) => {
      if (endedIds()[convId]) return;
      // Ağır küfür 3. kez tekrarlandıysa modele hiç sormadan sohbeti kapat.
      if (abuseStrikes(history) >= 3) {
        cancelRef.current?.();
        const reason = "Tekrarlanan küfür ve hakaret";
        const e = { reason, at: Date.now() };
        lockConv(convId, e);
        const closing: Message = {
          id: uid(),
          role: "assistant",
          content: "Bu sohbet, tekrarlanan küfür ve hakaret nedeniyle sonlandırıldı.",
          createdAt: Date.now(),
          status: "done",
          endsChat: { reason },
        };
        setConvs((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, ended: e, messages: [...c.messages, closing], updatedAt: Date.now() } : c)),
        );
        return;
      }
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
        if (status === "done") {
          optsRef.current.onUsage({
            msgs: 1,
            tokensIn: estTokens(prompt.length),
            tokensOut: estTokens(cText.length + rText.length),
            images: isImage ? 1 : 0,
          });
          optsRef.current.onDone?.(msgId, cText);
        }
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

  const newChat = useCallback((folderId?: string | null) => {
    setActiveId(null);
    setPendingFolderId(folderId ?? null);
  }, []);

  const send = useCallback(
    (text: string, attachments: Attachment[] = []) => {
      const content = text.trim();
      if (!content && attachments.length === 0) return;
      if (isEnded(activeId, convs.find((c) => c.id === activeId))) return;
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
          folderId: pendingFolderId,
        };
        setConvs((prev) => [conv, ...prev]);
        setActiveId(convId);
        setPendingFolderId(null);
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
      if (!active || isEnded(active.id, active)) return;
      const idx = active.messages.findIndex((m) => m.id === msgId);
      if (idx < 1) return;
      let u = idx - 1;
      while (u >= 0 && active.messages[u].role !== "user") u--;
      if (u < 0) return;
      cancelRef.current?.();
      const convId = active.id;
      setConvs((prev) => prev.map((c) => (c.id === convId ? forkAt(c, u + 1) : c)));
      runAssistant(convId, active.messages.slice(0, u + 1));
    },
    [active, runAssistant],
  );

  /** Kullanıcı mesajını düzenleyip bu noktadan yeniden gönderir. */
  const editAndResend = useCallback(
    (msgId: string, text: string) => {
      if (!active || isEnded(active.id, active)) return;
      const idx = active.messages.findIndex((m) => m.id === msgId);
      if (idx < 0) return;
      const content = text.trim();
      if (!content) return;
      cancelRef.current?.();
      const convId = active.id;
      const original = active.messages[idx];
      const edited: Message = { ...original, id: uid(), content, createdAt: Date.now() };
      setConvs((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const f = forkAt(c, idx);
          return {
            ...f,
            title: idx === 0 ? (makeTitle(content) ?? UNTITLED) : c.title,
            messages: [...f.messages, edited],
            updatedAt: Date.now(),
          };
        }),
      );
      runAssistant(convId, [...active.messages.slice(0, idx), edited]);
    },
    [active, runAssistant],
  );

  const deleteMessage = useCallback(
    (msgId: string) => {
      if (!active || isEnded(active.id, active)) return;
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

  const selectConversation = useCallback((id: string) => {
    setActiveId(id);
    setPendingFolderId(null);
  }, []);

  const patchConv = useCallback((id: string, patch: Partial<Conversation>) => {
    setConvs((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  const togglePin = useCallback((id: string) => {
    setConvs((prev) => prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c)));
  }, []);

  const moveToFolder = useCallback((id: string, folderId: string | null) => {
    setConvs((prev) => prev.map((c) => (c.id === id ? { ...c, folderId } : c)));
  }, []);

  /** Klasör silinince içindeki sohbetler klasörsüz kalır. */
  const releaseFolder = useCallback((folderId: string) => {
    setConvs((prev) => prev.map((c) => (c.folderId === folderId ? { ...c, folderId: null } : c)));
  }, []);

  /** Cevap dalları arasında geçiş: `key` dalın başladığı yerden önceki mesajın kimliğidir. */
  const switchBranch = useCallback(
    (key: string, target: number) => {
      if (!activeId || isEnded(activeId, convs.find((c) => c.id === activeId))) return;
      cancelRef.current?.();
      setConvs((prev) =>
        prev.map((c) => {
          if (c.id !== activeId) return c;
          const f = c.forks?.[key];
          if (!f || target < 0 || target >= f.variants.length || target === f.current) return c;
          const i = key === "root" ? 0 : c.messages.findIndex((m) => m.id === key) + 1;
          if (key !== "root" && i === 0) return c;
          const variants = f.variants.slice();
          variants[f.current] = c.messages.slice(i);
          return {
            ...c,
            messages: [...c.messages.slice(0, i), ...variants[target]],
            forks: { ...c.forks, [key]: { variants, current: target } },
            updatedAt: Date.now(),
          };
        }),
      );
    },
    [activeId, convs],
  );

  const importConversation = useCallback((conv: Conversation) => {
    setConvs((prev) => [conv, ...prev]);
    setActiveId(conv.id);
  }, []);

  return {
    convs,
    active,
    activeId: active?.id ?? null,
    pendingFolderId: active ? null : pendingFolderId,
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
    setConvs,
    patchConv,
    togglePin,
    moveToFolder,
    releaseFolder,
    switchBranch,
    importConversation,
  };
}
