/**
 * Ajan terminali: izole (COOP/COEP) sekmede KALICI bir Wasmer sandbox tutar.
 * Ana uygulama bu sekmeyle BroadcastChannel("sentez-agent") üzerinden konuşur (aynı origin, sunucu yok).
 * İstek: {id, op, ...}  →  yanıt: {id, ok, ...}
 */
import { Wasmer, type CommandRef, type Package, type PackageLoadProgress, type Sandbox } from "@wasmer/sdk/browser";
import JSZip from "jszip";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import type { BridgeRequest } from "../lib/sandboxBridge";

const ROOT = "/workspace";
const MAX_OUT = 20_000; // modele dönen çıktı sınırı (baş + son)
const MAX_FILE_READ = 200_000;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const statusEl = $("status");
const dot = $("dot");
const setStatus = (text: string, kind: "ok" | "busy" | "err" | "" = "") => {
  statusEl.textContent = text;
  dot.className = kind;
};

const term = new Terminal({ convertEol: true, scrollback: 5000, fontSize: 13, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", theme: { background: "#0d0d0d" }, disableStdin: true });
const fit = new FitAddon();
term.loadAddon(fit);
term.open($("term"));
fit.fit();
addEventListener("resize", () => fit.fit());
const C = { dim: "\x1b[2m", cyan: "\x1b[36m", red: "\x1b[31m", green: "\x1b[32m", yellow: "\x1b[33m", off: "\x1b[0m" };
const say = (s: string) => term.write(s.replace(/\r?\n/g, "\r\n") + "\r\n");
/** Ajanın yaptığı her işlemi terminalde `$ komut` olarak göster. */
const showCmd = (s: string) => say(`${C.cyan}$ ${s}${C.off}`);

/* ───────────── Sandbox yaşam döngüsü ───────────── */

let wasmer: Wasmer | null = null;
let sandbox: Sandbox | null = null;
let phase: "loading" | "ready" | "error" = "loading";
let phaseMsg = "Hazırlanıyor…";
let pythonOk = false;
let bashCmd: CommandRef | null = null; // python paketi de "bash" sağladığı için paket-nitelikli seçilir
let wispUrl = "";
let booting: Promise<void> = Promise.resolve();

const mb = (n: number) => (n / 1048576).toFixed(1);
const progress = (name: string) => (p: PackageLoadProgress) => {
  const pct = p.download.percent;
  setStatus(p.phase === "ready" ? `${name} hazır` : `${name} indiriliyor… ${pct != null ? `%${Math.round(pct)}` : `${mb(p.download.downloadedBytes)} MB`}`, "busy");
};

async function boot() {
  phase = "loading";
  try {
    if (!crossOriginIsolated) throw new Error("Bu sayfa çapraz-köken yalıtımlı değil (COOP/COEP başlıkları eksik). README'deki Hosting bölümüne bak.");
    setStatus("Wasmer başlatılıyor…", "busy");
    wasmer ??= new Wasmer();
    await wasmer.ready();

    const pkgs: Package[] = [];
    const bashPkg = await wasmer.packages.load("wasmer/bash", { onProgress: progress("bash") });
    bashCmd = bashPkg.command("bash");
    pkgs.push(bashPkg);
    try {
      pkgs.push(await wasmer.packages.load("python/python@=3.13.20", { onProgress: progress("python") }));
      pythonOk = true;
    } catch (e) {
      pythonOk = false;
      say(`${C.yellow}⚠ python paketi yüklenemedi: ${e instanceof Error ? e.message : e}${C.off}`);
    }

    wispUrl = (localStorage.getItem("sentez:wisp") ?? "").trim();
    await sandbox?.close().catch(() => {});
    sandbox = await wasmer.sandboxes.create({
      packages: pkgs,
      ...(wispUrl ? { network: { mode: "wisp" as const, url: wispUrl } } : {}),
    });
    await sandbox.fs.mkdir(ROOT, { recursive: true }).catch(() => {});

    phase = "ready";
    phaseMsg = "Hazır";
    setStatus(`Hazır · bash${pythonOk ? " + python" : ""} · ağ: ${wispUrl ? "Wisp" : "kapalı"} · ajan bekleniyor`, "ok");
    say(`${C.green}✔ Sandbox hazır${C.off} ${C.dim}(/workspace, oturum boyunca kalıcı; bu sekmeyi kapatma)${C.off}`);
  } catch (e) {
    phase = "error";
    phaseMsg = e instanceof Error ? e.message : String(e);
    setStatus("Hata: " + phaseMsg, "err");
    say(`${C.red}✖ ${phaseMsg}${C.off}`);
  }
}

$("restart").onclick = () => {
  if (!confirm("Sandbox yeniden kurulacak ve /workspace içindeki her şey silinecek. Devam?")) return;
  term.reset();
  booting = boot();
};

/* ───────────── Yardımcılar ───────────── */

/** Yolu /workspace altına sabitler; '..' ile dışarı çıkılamaz. */
function abs(p: unknown): string {
  const parts: string[] = [];
  for (const s of String(p ?? "").replace(/\\/g, "/").replace(/^\/workspace(\/|$)/, "").split("/")) {
    if (!s || s === ".") continue;
    if (s === "..") throw new Error("Yolda '..' kullanılamaz");
    parts.push(s);
  }
  return parts.length ? `${ROOT}/${parts.join("/")}` : ROOT;
}
const dirOf = (p: string) => p.slice(0, p.lastIndexOf("/")) || ROOT;
const rel = (p: string) => p.slice(ROOT.length + 1);

function squash(s: string): { text: string; truncated: boolean } {
  if (s.length <= MAX_OUT) return { text: s, truncated: false };
  const h = Math.floor(MAX_OUT / 2);
  return { text: `${s.slice(0, h)}\n…[${s.length - MAX_OUT} karakter atlandı]…\n${s.slice(-h)}`, truncated: true };
}

const needSandbox = (): Sandbox => {
  if (!sandbox || phase !== "ready") throw new Error(phase === "error" ? `Sandbox başlatılamadı: ${phaseMsg}` : "Sandbox hâlâ hazırlanıyor");
  return sandbox;
};

async function walk(dir: string, out: { path: string; kind: string; size: number }[], depth: number, limit: number) {
  const sb = needSandbox();
  for (const e of await sb.fs.readDir(dir)) {
    if (out.length >= limit) return;
    const p = `${dir}/${e.name}`;
    out.push({ path: rel(p), kind: e.kind, size: e.size });
    if (e.kind === "directory" && depth > 0 && !/^(node_modules|\.git)$/.test(e.name)) await walk(p, out, depth - 1, limit);
  }
}

async function filesUnder(dir: string, acc: string[] = []): Promise<string[]> {
  const sb = needSandbox();
  for (const e of await sb.fs.readDir(dir)) {
    const p = `${dir}/${e.name}`;
    if (e.kind === "directory") await filesUnder(p, acc);
    else acc.push(p);
  }
  return acc;
}

/* ───────────── İşlemler ───────────── */

async function exec(command: string, timeoutSec: number) {
  const sb = needSandbox();
  say(`${C.cyan}$ ${command}${C.off}`);
  const dec = { out: new TextDecoder(), err: new TextDecoder() };
  const parts: string[] = [];
  let size = 0;
  const take = (d: TextDecoder, chunk: Uint8Array) => {
    const s = d.decode(chunk, { stream: true });
    term.write(s.replace(/\r?\n/g, "\r\n"));
    if (size < 400_000) {
      parts.push(s);
      size += s.length;
    }
  };
  const proc = await sb.command(bashCmd ?? "bash", ["-c", command], { cwd: ROOT }).spawn({ stdin: "closed" });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void proc.kill();
  }, timeoutSec * 1000);
  setStatus(`Çalışıyor: ${command.slice(0, 60)}`, "busy");
  try {
    const pump = async (s: AsyncIterable<Uint8Array> | null, d: TextDecoder) => {
      if (s) for await (const c of s) take(d, c);
    };
    await Promise.all([pump(proc.stdout, dec.out), pump(proc.stderr, dec.err)]);
    const res = await proc.wait({ check: false });
    const { text, truncated } = squash(parts.join(""));
    say(`${res.exitCode === 0 ? C.green : C.red}↳ çıkış kodu ${res.exitCode}${timedOut ? " (zaman aşımı, öldürüldü)" : ""}${C.off}`);
    return { exitCode: res.exitCode, timedOut, output: text, truncated };
  } finally {
    clearTimeout(timer);
    setStatus(`Hazır · bash${pythonOk ? " + python" : ""} · ağ: ${wispUrl ? "Wisp" : "kapalı"} · ajan bekleniyor`, "ok");
  }
}

type FileIn = { path: string; content?: string; data?: ArrayBuffer | Uint8Array };

async function writeFiles(files: FileIn[]) {
  const sb = needSandbox();
  const done: string[] = [];
  for (const f of files) {
    const p = abs(f.path);
    if (p === ROOT) throw new Error("Geçersiz dosya yolu: " + f.path);
    await sb.fs.mkdir(dirOf(p), { recursive: true }).catch(() => {});
    await sb.fs.writeFile(p, f.data ? new Uint8Array(f.data as ArrayBuffer) : (f.content ?? ""));
    done.push(rel(p));
  }
  say(`${C.dim}✎ yazıldı: ${done.join(", ").slice(0, 200)}${C.off}`);
  return done;
}

async function handle(req: BridgeRequest): Promise<Record<string, unknown>> {
  switch (req.op) {
    case "ping":
      return { phase, message: phaseMsg, python: pythonOk, wisp: !!wispUrl };
    case "exec": {
      await booting;
      const t = Math.min(Math.max(Number(req.timeout) || 60, 1), 600);
      return await exec(String(req.command ?? ""), t);
    }
    case "write":
      await booting;
      showCmd(`cat > ${(req.files ?? []).map((f) => rel(abs(f.path))).join(" ").slice(0, 160)}`);
      return { written: await writeFiles(req.files ?? []) };
    case "read": {
      await booting;
      const sb = needSandbox();
      const p = abs(req.path);
      showCmd(`cat ${rel(p) || "."}`);
      if (req.binary) return { data: (await sb.fs.readFile(p)).slice().buffer };
      const bytes = await sb.fs.readFile(p);
      const s = new TextDecoder().decode(bytes);
      return { text: s.slice(0, MAX_FILE_READ), size: bytes.length, truncated: s.length > MAX_FILE_READ };
    }
    case "ls": {
      await booting;
      const entries: { path: string; kind: string; size: number }[] = [];
      showCmd(`ls${req.recursive ? " -R" : ""} ${rel(abs(req.path)) || "."}`);
      await walk(abs(req.path), entries, req.recursive ? 6 : 0, 500);
      return { entries, truncated: entries.length >= 500 };
    }
    case "delete": {
      await booting;
      const p = abs(req.path);
      if (p === ROOT) throw new Error("Çalışma alanının kökü silinemez");
      showCmd(`rm -rf ${rel(p)}`);
      await needSandbox().fs.remove(p, { recursive: true });
      say(`${C.dim}🗑 silindi: ${rel(p)}${C.off}`);
      return {};
    }
    case "import": {
      await booting;
      const base = abs(req.dir);
      if (req.zip) {
        showCmd(`unzip ${req.name || "arsiv.zip"} -d ${base}`);
        const zip = await JSZip.loadAsync(req.zip);
        const list = Object.values(zip.files).filter((f) => !f.dir);
        if (list.length > 5000) throw new Error("Zip çok büyük (5000+ dosya)");
        const files: FileIn[] = [];
        for (const f of list) files.push({ path: `${base}/${f.name}`, data: await f.async("uint8array") });
        const n = (await writeFiles(files)).length;
        say(`${C.green}↳ ${n} dosya açıldı${C.off}`);
        return { written: n };
      }
      showCmd(`cp ${(req.files ?? []).map((f) => f.path).join(" ").slice(0, 120)} ${base}/`);
      const files = (req.files ?? []).map((f) => ({ ...f, path: `${base}/${f.path}` }));
      return { written: (await writeFiles(files)).length };
    }
    case "export": {
      await booting;
      const base = abs(req.dir);
      showCmd(`zip -r ${(rel(base) || "calisma-alani").split("/").pop()}.zip ${rel(base) || "."}`);
      const zip = new JSZip();
      const list = await filesUnder(base);
      if (!list.length) throw new Error("Dışa aktarılacak dosya yok");
      if (list.length > 5000) throw new Error("Çok fazla dosya (5000+)");
      for (const p of list) zip.file(p.slice(base.length + 1), await needSandbox().fs.readFile(p));
      const data = await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
      say(`${C.dim}📦 zip hazırlandı: ${list.length} dosya${C.off}`);
      return { data, count: list.length };
    }
    default:
      throw new Error("Bilinmeyen op: " + String((req as { op: unknown }).op));
  }
}

/* ───────────── Kanal ───────────── */

async function start() {
  const ch = new BroadcastChannel("sentez-agent");
  ch.onmessage = async (ev: MessageEvent) => {
    const req = ev.data as BridgeRequest;
    if (!req || typeof req !== "object" || !("op" in req) || typeof req.id !== "string") return;
    try {
      const res = await handle(req);
      ch.postMessage({ id: req.id, ok: true, ...res });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      say(`${C.red}✖ ${req.op}: ${msg}${C.off}`);
      ch.postMessage({ id: req.id, ok: false, error: msg });
    }
  };
  // Aynı anda yalnızca bir terminal dinler (köprü sekmeler arası çalışır). Diğerleri sırada bekler;
  // kilidi tutan kapanınca sıradaki otomatik devralır.
  if (navigator.locks) {
    setStatus("Başka bir pencerede ajan terminali çalışıyor; yedek olarak bekleniyor", "");
    say(`${C.dim}Başka bir sekmede ajan terminali çalışıyor. O kapanınca burası devralır.${C.off}`);
    void navigator.locks.request("sentez-agent-tab", () => {
      booting = boot();
      return new Promise<void>(() => {}); // pencere kapanana dek tut
    });
  } else {
    booting = boot();
  }
}

if (new URLSearchParams(location.search).has("embed")) document.querySelector<HTMLElement>("#bar b")?.remove();
void start();
