import { Wasmer, type Package, type PackageLoadProgress, type Process, type Sandbox } from "@wasmer/sdk/browser";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import type { RunLang } from "../lib/codeBlocks";

type F = { path: string; code: string };
type Job = { entry: string; lang: RunLang; files: F[] };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = $("status");
const stopBtn = $<HTMLButtonElement>("stop");

// Gerçek terminal: ANSI renk, imleç, ekran temizleme ve girdi (stdin) burada çalışır
const term = new Terminal({ convertEol: true, scrollback: 2000, fontSize: 13, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", theme: { background: "#0d0d0d" }, cursorBlink: true });
const fit = new FitAddon();
term.loadAddon(fit);
term.open($("term"));
fit.fit();
const write = (s: string) => term.write(s);

/** `clear` / `cls` ikilisi WASIX'te yok; ekranı ANSI koduyla temizle. Betik __main__ olarak çalışır. */
const PY_PRELUDE = [
  "import os, sys, runpy",
  "_sys = os.system",
  "os.system = lambda c: (sys.stdout.write('\\x1b[2J\\x1b[H'), sys.stdout.flush(), 0)[-1] if str(c).strip() in ('clear', 'cls') else _sys(c)",
  "f = sys.argv[1]; sys.argv = sys.argv[1:]",
  "runpy.run_path(f, run_name='__main__')",
].join("\n");

/** Her dil için Wasmer paketi ve komutu. Paketler Wasmer registry'sinden indirilir. */
const RUNTIMES: Record<RunLang, { pkg: string; command?: string; args: (file: string) => string[]; label: string }> = {
  python: { pkg: "python/python@=3.13.20", command: "python", args: (f) => ["-u", "-c", PY_PRELUDE, f], label: "Python 3.13" },
  js: { pkg: "wasmer/edgejs@0.2.0", args: (f) => [f], label: "Node uyumlu JS (EdgeJS)" },
  sh: { pkg: "wasmer/bash", command: "bash", args: (f) => [f], label: "Bash" },
  php: { pkg: "php/php-32@8.3.2102", command: "php", args: (f) => [f], label: "PHP 8.3" },
};

function load(): Job | null {
  const id = new URLSearchParams(location.search).get("id");
  if (!id) return null;
  try {
    return JSON.parse(localStorage.getItem(`sentez:run:${id}`) ?? "null");
  } catch {
    return null;
  }
}

const mb = (n: number) => (n / 1048576).toFixed(1);
const onPackageProgress = (p: PackageLoadProgress) => {
  const pct = p.download.percent;
  status.textContent =
    p.phase === "ready"
      ? "Paket hazır"
      : `Paket indiriliyor… ${pct != null ? `%${Math.round(pct)}` : `${mb(p.download.downloadedBytes)} MB`}`;
};

let wasmer: Wasmer | null = null;
let sandbox: Sandbox | null = null;
let proc: Process | null = null;
let inputSub: { dispose(): void } | null = null;
let resizeSub: { dispose(): void } | null = null;
addEventListener("resize", () => fit.fit());

async function pump(stream: AsyncIterable<Uint8Array> | null) {
  if (!stream) return;
  const dec = new TextDecoder();
  for await (const chunk of stream) write(dec.decode(chunk, { stream: true }));
}

async function run(job: Job) {
  term.reset();
  const rt = RUNTIMES[job.lang];
  try {
    if (!crossOriginIsolated) throw new Error("Bu sayfa çapraz-köken yalıtımlı değil (COOP/COEP başlıkları eksik). README'deki Hosting bölümüne bak.");

    status.textContent = "Wasmer başlatılıyor…";
    wasmer ??= new Wasmer();
    await wasmer.ready();

    const files: Record<string, string> = {};
    for (const f of job.files) files[f.path.replace(/^\/+/, "")] = f.code;
    const pkg: Package = await wasmer.packages.load(rt.pkg, { onProgress: onPackageProgress });
    sandbox = await wasmer.sandboxes.create({ packages: [pkg], files });

    // Komut adı sabit değilse paketin kendi giriş noktası kullanılır
    const cmd = sandbox.command(rt.command ?? pkg, rt.args(`/workspace/${job.entry}`), { cwd: "/workspace" });

    status.textContent = `${rt.label} · ${job.entry} çalışıyor…`;
    stopBtn.hidden = false;
    fit.fit();
    proc = await cmd.spawn({ terminal: { columns: term.cols, rows: term.rows } });
    const p = proc;
    inputSub = term.onData((d) => void p.stdin?.write(d));
    resizeSub = term.onResize(({ cols, rows }) => p.resizeTerminal(cols, rows));
    void pump(p.stdout);
    void pump(p.stderr);
    const out = await proc.wait({ check: false });
    status.textContent = `${job.entry} bitti (çıkış kodu ${out.exitCode}${out.reason !== "exited" ? `, ${out.reason}` : ""})`;
  } catch (e) {
    status.textContent = "Hata";
    write(`\r\n\x1b[31m✖ ${e instanceof Error ? e.message : String(e)}\x1b[0m\r\n`);
  } finally {
    stopBtn.hidden = true;
    inputSub?.dispose();
    resizeSub?.dispose();
    proc = null;
    await sandbox?.close().catch(() => {});
    sandbox = null;
  }
}

stopBtn.onclick = () => void proc?.kill();

const job = load();
if (!job) {
  status.textContent = "Dosya bulunamadı. Sohbet panelinden “Çalıştır”a bas.";
} else {
  $("restart").onclick = () => location.reload();
  void run(job);
}
