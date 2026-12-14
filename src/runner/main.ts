import { WebContainer, type FileSystemTree } from "@webcontainer/api";

type F = { path: string; code: string };
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const term = $("term");
const status = $("status");
const pv = $("pv");

const write = (s: string) => {
  // ANSI renk/imleç kodlarını sadeleştir
  term.append(s.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, "").replace(/\r(?!\n)/g, "\n"));
  term.scrollTop = term.scrollHeight;
};

function toTree(files: F[]): FileSystemTree {
  const root: FileSystemTree = {};
  for (const f of files) {
    const parts = f.path.split("/").filter(Boolean);
    let cur = root;
    parts.forEach((p, i) => {
      if (i === parts.length - 1) cur[p] = { file: { contents: f.code } };
      else {
        if (!cur[p] || !("directory" in cur[p])) cur[p] = { directory: {} };
        cur = (cur[p] as { directory: FileSystemTree }).directory;
      }
    });
  }
  return root;
}

let wc: WebContainer | null = null;

async function run(files: F[]) {
  term.textContent = "";
  pv.innerHTML = '<div id="empty">Sunucu açılınca önizleme burada görünür</div>';
  try {
    if (!crossOriginIsolated) throw new Error("Bu sayfa çapraz-köken yalıtımlı değil (COOP/COEP başlıkları eksik). README'deki Hosting bölümüne bak.");
    status.textContent = "WebContainer başlatılıyor…";
    wc ??= await WebContainer.boot();
    await wc.mount(toTree(files));

    const pkg = JSON.parse(files.find((f) => f.path === "package.json")?.code ?? "{}");
    const script = pkg.scripts?.dev ? "dev" : pkg.scripts?.start ? "start" : null;

    status.textContent = "npm install çalışıyor…";
    const install = await wc.spawn("npm", ["install", "--no-audit", "--no-fund"]);
    install.output.pipeTo(new WritableStream({ write: write }));
    if ((await install.exit) !== 0) throw new Error("npm install başarısız oldu");

    if (!script) {
      const entry = pkg.main ?? "index.js";
      status.textContent = `node ${entry} çalışıyor…`;
      const p = await wc.spawn("node", [entry]);
      p.output.pipeTo(new WritableStream({ write }));
      status.textContent = `node ${entry} bitti (çıkış kodu ${await p.exit})`;
      return;
    }
    wc.on("server-ready", (_port, url) => {
      pv.innerHTML = "";
      const fr = document.createElement("iframe");
      fr.src = url;
      pv.append(fr);
      status.textContent = `Çalışıyor · npm run ${script}`;
    });
    status.textContent = `npm run ${script}…`;
    const p = await wc.spawn("npm", ["run", script]);
    p.output.pipeTo(new WritableStream({ write }));
  } catch (e) {
    status.textContent = "Hata";
    write(`\n✖ ${e instanceof Error ? e.message : String(e)}\n`);
  }
}

function load(): F[] | null {
  const id = new URLSearchParams(location.search).get("id");
  if (!id) return null;
  try {
    return JSON.parse(localStorage.getItem(`sentez:run:${id}`) ?? "null");
  } catch {
    return null;
  }
}

const files = load();
if (!files) {
  status.textContent = "Dosya bulunamadı. Sohbet panelinden “Node'da çalıştır”a bas.";
} else {
  $("restart").onclick = () => location.reload();
  void run(files);
}
