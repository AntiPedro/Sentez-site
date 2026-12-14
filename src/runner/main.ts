import { Wasmer, type Package, type PackageLoadProgress, type Process, type Sandbox } from "@wasmer/sdk/browser";
import type { RunLang } from "../lib/codeBlocks";

type F = { path: string; code: string };
type Job = { entry: string; lang: RunLang; files: F[] };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const term = $("term");
const status = $("status");
const stdinForm = $<HTMLFormElement>("stdin-form");
const stdinInput = $<HTMLInputElement>("stdin");
const stopBtn = $<HTMLButtonElement>("stop");

/** Her dil için Wasmer paketi ve komutu. Paketler Wasmer registry'sinden indirilir. */
const RUNTIMES: Record<RunLang, { pkg: string; command?: string; args: (file: string) => string[]; label: string }> = {
  python: { pkg: "python/python@=3.13.20", command: "python", args: (f) => ["-u", f], label: "Python 3.13" },
  js: { pkg: "wasmer/edgejs@0.2.0", args: (f) => [f], label: "Node uyumlu JS (EdgeJS)" },
  sh: { pkg: "wasmer/bash", command: "bash", args: (f) => [f], label: "Bash" },
  php: { pkg: "php/php-32@8.3.2102", command: "php", args: (f) => [f], label: "PHP 8.3" },
};

const write = (s: string, cls = "") => {
  const span = document.createElement("span");
  if (cls) span.className = cls;
  // ANSI renk/imleç kodlarını sadeleştir
  span.textContent = s.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, "").replace(/\r(?!\n)/g, "\n");
  term.append(span);
  term.scrollTop = term.scrollHeight;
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

async function pump(stream: AsyncIterable<Uint8Array> | null, cls = "") {
  if (!stream) return;
  const dec = new TextDecoder();
  for await (const chunk of stream) write(dec.decode(chunk, { stream: true }), cls);
}

async function run(job: Job) {
  term.textContent = "";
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
    stdinForm.hidden = false;
    proc = await cmd.spawn({ stdin: "pipe", stdout: "pipe", stderr: "pipe" });
    void pump(proc.stdout);
    void pump(proc.stderr, "err");
    const out = await proc.wait({ check: false });
    status.textContent = `${job.entry} bitti (çıkış kodu ${out.exitCode}${out.reason !== "exited" ? `, ${out.reason}` : ""})`;
  } catch (e) {
    status.textContent = "Hata";
    write(`\n✖ ${e instanceof Error ? e.message : String(e)}\n`, "err");
  } finally {
    stopBtn.hidden = true;
    stdinForm.hidden = true;
    proc = null;
    await sandbox?.close().catch(() => {});
    sandbox = null;
  }
}

stdinForm.onsubmit = (e) => {
  e.preventDefault();
  const line = stdinInput.value + "\n";
  stdinInput.value = "";
  write(line, "echo");
  void proc?.stdin?.write(line);
};
stopBtn.onclick = () => void proc?.kill();

const job = load();
if (!job) {
  status.textContent = "Dosya bulunamadı. Sohbet panelinden “Çalıştır”a bas.";
} else {
  $("restart").onclick = () => location.reload();
  void run(job);
}
