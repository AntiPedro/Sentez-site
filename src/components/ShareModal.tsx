import { useEffect, useState } from "react";
import { Check, Copy, Link2, Loader2, Share2, Trash2, X } from "lucide-react";
import type { Conversation } from "../types";
import type { AuthApi } from "../lib/useAuth";
import { createShare, revokeShare, type ShareResult } from "../lib/share";
import { copyText } from "../lib/utils";
import { Modal } from "./Modal";

type Props = {
  conv: Conversation;
  auth: AuthApi;
  onShareId: (id: string | undefined) => void;
  onClose: () => void;
};

export function ShareModal(props: Props) {
  return (
    <Modal onClose={props.onClose} className="max-w-md">
      {(close) => <Body {...props} onClose={close} />}
    </Modal>
  );
}

function Body({ conv, auth, onShareId, onClose }: Props) {
  const [res, setRes] = useState<ShareResult | null>(null);
  const [busy, setBusy] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const create = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await createShare(conv, auth.client, auth.user?.id ?? null);
      setRes(r);
      onShareId(r.shareId);
    } catch {
      setError("Bağlantı oluşturulamadı. Tekrar dene.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void create();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const copy = async () => {
    if (res && (await copyText(res.url))) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const revoke = async () => {
    if (conv.shareId) {
      setBusy(true);
      await revokeShare(auth.client, conv.shareId);
      onShareId(undefined);
    }
    onClose();
  };

  const nativeShare = typeof navigator !== "undefined" && "share" in navigator;

  return (
    <div className="p-6">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Share2 size={18} />
            Sohbeti paylaş
          </h2>
          <p className="mt-1 truncate text-sm text-muted">{conv.title}</p>
        </div>
        <button onClick={onClose} aria-label="Kapat" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-hover hover:text-fg">
          <X size={18} />
        </button>
      </div>

      {busy && !res ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted">
          <Loader2 size={16} className="animate-spin" />
          Bağlantı hazırlanıyor…
        </div>
      ) : res ? (
        <>
          <div className="flex items-center gap-2 rounded-xl bg-surface p-1.5 pl-3 ring-1 ring-line">
            <Link2 size={15} className="shrink-0 text-muted" />
            <input readOnly value={res.url} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
            <button onClick={copy} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-sm text-ink-fg hover:opacity-85">
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? "Kopyalandı" : "Kopyala"}
            </button>
          </div>
          <p className="mt-3 text-[13px] leading-5 text-muted">
            {res.embedded
              ? "Sohbetin içeriği bağlantının içine gömüldü; sunucuda saklanmaz. Bağlantıya sahip olan herkes salt okunur görür. Kısa ve iptal edilebilir bağlantı için giriş yap."
              : "Bağlantıya sahip olan herkes bu sohbeti salt okunur görebilir. İstediğin an bağlantıyı kapatabilirsin. Sohbete sonradan eklenen mesajlar paylaşıma yansımaz."}
          </p>
          <div className="mt-4 flex items-center justify-between gap-2">
            {conv.shareId || res.shareId ? (
              <button onClick={revoke} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-red-500 hover:bg-hover">
                <Trash2 size={14} />
                Bağlantıyı kapat
              </button>
            ) : (
              <span />
            )}
            {nativeShare && (
              <button
                onClick={() => navigator.share({ title: conv.title, url: res.url }).catch(() => undefined)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-surface px-3.5 py-2 text-sm ring-1 ring-line hover:bg-hover"
              >
                <Share2 size={14} />
                Paylaş…
              </button>
            )}
          </div>
        </>
      ) : null}
      {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
    </div>
  );
}
