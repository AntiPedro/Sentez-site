import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Attachment, Conversation, Effort, Message, Settings, Source, UsageDay } from "../types";
import { abuseStrikes } from "./abuse";
import { loadJSON, saveJSON, trySaveJSON, uid } from "./utils";
import { buildReply } from "./mock";
import type { ErrorCode } from "./errors";
import { ApiError, apiBase, buildChatMessages, generateImage, resolveApiKey, streamChat } from "./api";
import { modelThinks, realModelId } from "./models";
import { makeTitle, UNTITLED } from "./title";
import { webSearch } from "./webSearch";
import { runAgent } from "./agent";

const KEY = "sentez:conversations";
const ACTIVE_KEY = "sentez:active";

function loadConvs(): Conversation[] {
  const list = loadJSON<Conversation[]>(KEY, []);
  if (!Array.isArray(list)) return [];
  const locks = loadJSON<Record<string, { reason: string; at: number }>>("sentez:ended", {});
  for (const [id, e] of Object.entries(locks)) lockMem.set(id, e);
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

/**
 * Açık sayfada bellekte tutulan kilitler. Kilit bekçisi (aşağıda) bunları periyodik olarak
 * localStorage'a geri yazar: console'dan "sentez:ended" silinse ya da sohbet verisinden
 * ended açılsa bile kilit en geç birkaç saniyede geri gelir.
 */
const lockMem = new Map<string, { reason: string; at: number }>();

const lockConv = (id: string, e: { reason: string; at: number }) => {
  lockMem.set(id, e);
  saveJSON(ENDED_KEY, { ...endedIds(), [id]: e });
};
export const isEnded = (id: string | null | undefined, c?: Conversation | null) => !!(id && (c?.ended || endedIds()[id]));

/** Model yanıtının sonunda net bir vedalaşma iddiası: "bu sohbeti sonlandırıyorum", "seninle konuşmayacağım" vb. */
const END_CLAIM_RE =
  /(sohbeti (sonland|bitir|kapat)[ıi]yor)|seninle [^.!?\n]{0,40}(konuşma|yazışma)[^.!?\n]{0,20}(mayacağım|meyeceğim)|artık [^.!?\n]{0,25}(konuşmayacağım|yazışmayacağım)|sana bir daha [^.!?\n]{0,25}yazmayacağım/i;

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
  /** Sohbet başına aktif yanıt: convId → msgId. Farklı sohbetlerin yanıtları birbirini etkilemez. */
  const [streams, setStreams] = useState<Record<string, string>>({});
  /** Klasörün "+" düğmesiyle açılan yeni sohbetin gireceği klasör */
  const [pendingFolderId, setPendingFolderId] = useState<string | null>(null);
  /** Sohbet başına durdurma fonksiyonu: convId → cancel */
  const cancelRefs = useRef(new Map<string, () => void>());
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

  // Kilit bekçisi: bellekteki kilitleri localStorage'a ve state'e periyodik olarak geri yazar.
  // Console'dan "sentez:ended" silinirse, sohbet verisinden ended açılırsa ya da başka bir sekme
  // temizlerse kilit en geç 2 sn içinde geri gelir. (Tam koruma imkânsız: tüm depoyu temizleyip
  // sayfayı yenilemek kalıcı çözümdür — ama bu yol kasıtlı bir temizlik gerektirir.)
  useEffect(() => {
    const resync = () => {
      const stored = endedIds();
      let restored = false;
      for (const [id, e] of lockMem) {
        if (!stored[id]) {
          stored[id] = e;
          restored = true;
        }
      }
      if (restored) saveJSON(ENDED_KEY, stored);
      setConvs((prev) => {
        let changed = false;
        const next = prev.map((c) => {
          const e = stored[c.id];
          if (e && !c.ended) {
            changed = true;
            return { ...c, ended: e };
          }
          return c;
        });
        return changed ? next : prev;
      });
    };
    const t = setInterval(resync, 2000);
    addEventListener("storage", resync);
    addEventListener("focus", resync);
    return () => {
      clearInterval(t);
      removeEventListener("storage", resync);
      removeEventListener("focus", resync);
    };
  }, []);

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
    if (activeId) cancelRefs.current.get(activeId)?.();
  }, [activeId]);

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
    setStreams((prev) => {
      if (prev[convId] !== msgId) return prev;
      const next = { ...prev };
      delete next[convId];
      return next;
    });
  }, []);

  /** Gerçek Sentez API'sine istek atar (sohbet: SSE akışı, görsel: images/generations). */
  const runLive = useCallback(
    (convId: string, history: Message[], key: string) => {
      const { modelId, isImage, settings, effort, webSearch: wantWeb, onUsage, onDone } = optsRef.current;
      // Araçlar (web, dosya, sandbox, GitHub…) ayrı bir mod değil: görsel dışındaki her sohbette model için hazırdır.
      const doAgent = !isImage;
      const doSearch = wantWeb && !isImage;
      // Seçili altyapı: uç nokta ve Sentez adı → gerçek model kimliği (NIM modunda).
      const base = apiBase(settings);
      const realModel = realModelId(settings.apiProvider, modelId);
      const sendEffort = settings.apiProvider !== "nvidia";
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
      setStreams((p) => ({ ...p, [convId]: msgId }));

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
        setStreams((prev) => {
          if (prev[convId] !== msgId) return prev;
          const next = { ...prev };
          delete next[convId];
          return next;
        });
        if (cancelRefs.current.get(convId) === cancel) cancelRefs.current.delete(convId);
      };
      const cancel = () => {
        ctrl.abort();
        end({ status: "stopped" });
      };
      cancelRefs.current.set(convId, cancel);

      const fail = (e: unknown) => {
        if (ctrl.signal.aborted) return;
        const code: ErrorCode = e instanceof ApiError ? e.code : "unknown";
        end({ status: "error", error: code });
      };

      if (isImage) {
        generateImage({ key, model: realModel, prompt: query, signal: ctrl.signal, base })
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
            model: realModel,
            messages,
            abuseStrikes: abuseStrikes(history),
            effort,
            thinks: modelThinks(modelId),
            base,
            sendEffort,
            signal: ctrl.signal,
            settings,
            attachments: atts,
            // Ajan, geçerli turun düşünce sürecini TAM olarak bildirir → değiştirme semantiği.
            onReasoning: (t) => {
              rText = t;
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
          // Model end_conversation aracı çağırmasa bile kilidi koddan uygula:
          //  1) ısrarlı küfür/hakaret (3+),  2) yanıtın sonunda net vedalaşma ("seninle konuşmayacağım" vb.).
          if (!endReason && !ctrl.signal.aborted) {
            const strikes = abuseStrikes(history);
            if (strikes >= 3) applyEnd("Tekrarlanan küfür ve hakaret");
            else if (END_CLAIM_RE.test(cText.slice(-400))) applyEnd("Model sohbeti sonlandırdı");
          }
          const ok = !!(cText || rText || endReason);
          end({ status: ok ? "done" : "error", ...(ok ? {} : { error: "unknown" }), ...(endReason ? { endsChat: { reason: endReason } } : {}) });
          return;
        }
        await streamChat({
          key,
          model: realModel,
          messages,
          effort,
          thinks: modelThinks(modelId),
          base,
          sendEffort,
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
        cancelRefs.current.get(convId)?.();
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
      cancelRefs.current.get(convId)?.();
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
      setStreams((p) => ({ ...p, [convId]: msgId }));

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
        setStreams((prev) => {
          if (prev[convId] !== msgId) return prev;
          const next = { ...prev };
          delete next[convId];
          return next;
        });
        if (cancelRefs.current.get(convId) === cancel) cancelRefs.current.delete(convId);
      };

      const cancel = () => finish("stopped");
      cancelRefs.current.set(convId, cancel);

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
      // Yalnızca bu sohbetin yanıtı durdurulur; diğer sohbetlerdeki yanıtlar arka planda sürer.
      if (convId) cancelRefs.current.get(convId)?.();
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
      const convId = active.id;
      cancelRefs.current.get(convId)?.();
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
      const convId = active.id;
      cancelRefs.current.get(convId)?.();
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
      const convId = active.id;
      if (streams[convId] === msgId) cancelRefs.current.get(convId)?.();
      setConvs((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, messages: c.messages.filter((m) => m.id !== msgId) } : c)),
      );
    },
    [active, streams],
  );

  const deleteConversation = useCallback(
    (id: string) => {
      cancelRefs.current.get(id)?.();
      lockMem.delete(id);
      const locks = endedIds();
      if (locks[id]) {
        delete locks[id];
        saveJSON(ENDED_KEY, locks);
      }
      setConvs((prev) => prev.filter((c) => c.id !== id));
      setActiveId((cur) => (cur === id ? null : cur));
    },
    [],
  );

  const renameConversation = useCallback((id: string, title: string) => {
    const t = title.trim();
    if (!t) return;
    setConvs((prev) => prev.map((c) => (c.id === id ? { ...c, title: t.slice(0, 80) } : c)));
  }, []);

  const clearAll = useCallback(() => {
    for (const fn of cancelRefs.current.values()) fn();
    cancelRefs.current.clear();
    lockMem.clear();
    saveJSON(ENDED_KEY, {});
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
      cancelRefs.current.get(activeId)?.();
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
    streams,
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
