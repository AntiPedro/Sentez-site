import { useState } from "react";
import { Loader2, Mail, X } from "lucide-react";
import type { AuthApi } from "../lib/useAuth";
import { Modal } from "./Modal";
import { cn } from "../utils/cn";

type Props = { auth: AuthApi; onClose: () => void; onSetup: () => void };

export function AuthModal(props: Props) {
  return (
    <Modal onClose={props.onClose} className="max-w-sm">
      {(close) => <Body {...props} onClose={close} />}
    </Modal>
  );
}

const field =
  "w-full rounded-xl bg-surface px-3.5 py-2.5 text-sm outline-none ring-1 ring-line transition placeholder:text-muted/70 focus:ring-2 focus:ring-fg/30";

function Body({ auth, onClose, onSetup }: Props) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const run = async (fn: () => ReturnType<AuthApi["signIn"]>, closeOnOk = true) => {
    setBusy(true);
    setError("");
    setInfo("");
    const r = await fn();
    setBusy(false);
    if (!r.ok) setError(r.error);
    else if (r.info) setInfo(r.info);
    else if (closeOnOk) onClose();
  };

  if (!auth.configured) {
    return (
      <div className="p-6">
        <h2 className="text-lg font-semibold tracking-tight">Hesap ve eşitleme</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          Giriş yapıp sohbetlerini telefon ve bilgisayar arasında eşitlemek için önce bir Supabase projesi bağlaman gerekiyor.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-xl px-4 py-2 text-sm hover:bg-hover">
            Vazgeç
          </button>
          <button
            onClick={() => {
              onClose();
              onSetup();
            }}
            className="rounded-xl bg-ink px-4 py-2 text-sm text-ink-fg hover:opacity-85"
          >
            Supabase'i bağla
          </button>
        </div>
      </div>
    );
  }

  const valid = /\S+@\S+\.\S+/.test(email) && password.length >= 6;

  return (
    <div className="p-6">
      <div className="mb-5 flex items-start justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{mode === "in" ? "Giriş yap" : "Hesap oluştur"}</h2>
          <p className="mt-1 text-sm text-muted">Sohbetlerin tüm cihazlarında eşitlenir.</p>
        </div>
        <button onClick={onClose} aria-label="Kapat" className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-hover hover:text-fg">
          <X size={18} />
        </button>
      </div>

      <button
        onClick={() => run(() => auth.google(), false)}
        disabled={busy}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-surface px-4 py-2.5 text-sm ring-1 ring-line transition hover:bg-hover disabled:opacity-50"
      >
        <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
          <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
        </svg>
        Google ile devam et
      </button>

      <div className="my-4 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" />
        ya da e-posta
        <span className="h-px flex-1 bg-line" />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) void run(() => (mode === "in" ? auth.signIn(email.trim(), password) : auth.signUp(email.trim(), password)));
        }}
        className="space-y-2.5"
      >
        <input type="email" autoComplete="email" required placeholder="E-posta" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
        <input
          type="password"
          autoComplete={mode === "in" ? "current-password" : "new-password"}
          required
          minLength={6}
          placeholder="Şifre (en az 6 karakter)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={field}
        />
        <button
          type="submit"
          disabled={busy || !valid}
          className={cn("flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-ink-fg transition hover:opacity-85 disabled:opacity-40")}
        >
          {busy && <Loader2 size={15} className="animate-spin" />}
          {mode === "in" ? "Giriş yap" : "Kayıt ol"}
        </button>
      </form>

      <button
        onClick={() => /\S+@\S+\.\S+/.test(email) ? run(() => auth.magicLink(email.trim()), false) : setError("Önce e-posta adresini yaz.")}
        disabled={busy}
        className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm text-muted transition hover:bg-hover hover:text-fg disabled:opacity-50"
      >
        <Mail size={14} />
        Şifresiz giriş bağlantısı gönder
      </button>

      {error && (
        <p role="alert" className="mt-3 text-[13px] leading-5 text-red-500">
          {error}
        </p>
      )}
      {info && <p className="mt-3 text-[13px] leading-5 text-muted">{info}</p>}

      <p className="mt-4 text-center text-sm text-muted">
        {mode === "in" ? "Hesabın yok mu?" : "Zaten hesabın var mı?"}{" "}
        <button
          onClick={() => {
            setMode(mode === "in" ? "up" : "in");
            setError("");
            setInfo("");
          }}
          className="text-fg underline underline-offset-2"
        >
          {mode === "in" ? "Kayıt ol" : "Giriş yap"}
        </button>
      </p>
    </div>
  );
}
