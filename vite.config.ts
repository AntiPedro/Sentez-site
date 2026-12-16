import net from "node:net";
import path from "path";
import { lookup } from "node:dns/promises";
import { fileURLToPath } from "url";
import type { IncomingMessage, ServerResponse } from "node:http";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Wasmer SDK (SharedArrayBuffer) çapraz-köken yalıtım ister; ajan terminali ana sayfaya iframe olarak gömüldüğü için ana sayfa da yalıtılır. */
const isolateRunner = (): Plugin => {
  const mw = (req: { url?: string }, res: { setHeader: (k: string, v: string) => void }, next: () => void) => {
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    // runner*: require-corp (Safari dahil); ana uygulama: credentialless (üçüncü taraf kaynakları bozmaz)
    res.setHeader("Cross-Origin-Embedder-Policy", req.url?.startsWith("/runner") ? "require-corp" : "credentialless");
    next();
  };
  return { name: "isolate-runner", configureServer: (s) => void s.middlewares.use(mw), configurePreviewServer: (s) => void s.middlewares.use(mw) };
};

const NIM_UPSTREAM = "https://integrate.api.nvidia.com/v1";

/**
 * NIM proxy: /nim-api/* → https://integrate.api.nvidia.com/v1/*
 * NVIDIA NIM yalnızca build.nvidia.com origin'ine CORS izni verdiği için tarayıcıdan
 * doğrudan çağrılamaz; aynı origin üzerinden geçirilir. Yanıt akışı (SSE) aynen akar.
 * Üretimde karşılığı: Netlify/Vercel fonksiyonu (netlify/functions/nim.mjs, api/nim.ts).
 */
const nimProxy = (): Plugin => {
  const mw = async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const headers: Record<string, string> = {};
      const auth = req.headers.authorization;
      if (auth) headers.authorization = Array.isArray(auth) ? auth[0]! : auth;
      const ct = req.headers["content-type"];
      if (ct) headers["content-type"] = Array.isArray(ct) ? ct[0]! : ct;
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const upstream = await fetch(NIM_UPSTREAM + (req.url ?? "/"), { method: req.method, headers, body });
      const out: Record<string, string> = {};
      const oct = upstream.headers.get("content-type");
      if (oct) out["content-type"] = oct;
      res.writeHead(upstream.status, out);
      if (upstream.body) {
        const reader = upstream.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(value);
        }
      }
      res.end();
    } catch (e) {
      if (!res.headersSent) res.writeHead(502, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: String((e as Error)?.message ?? e) }));
    }
  };
  return {
    name: "nim-proxy",
    configureServer: (s) => void s.middlewares.use("/nim-api", mw),
    configurePreviewServer: (s) => void s.middlewares.use("/nim-api", mw),
  };
};

const PROXY_MAX = 5 * 1024 * 1024;

const privateIp = (ip: string) => {
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return privateIp(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
};

/**
 * Dev proxy: /api/proxy?url=... — Netlify fonksiyonunun (netlify/functions/proxy.mjs)
 * dev sunucusundaki karşılığı; SSRF koruması ve davranışıyla aynıdır.
 * Bu olmadan localhost'ta fetch_url/import_zip bu URL'e düşer, Vite'ın SPA fallback'i
 * index.html döndürür ("Sentez sayfası" / "zip dosyası değil" hatalarının sebebi bu).
 */
const devProxy = (): Plugin => {
  const mw = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url ?? "";
    if (url !== "/api/proxy" && !url.startsWith("/api/proxy?")) return next();
    const json = (s: number, m: string) => {
      if (!res.headersSent) res.writeHead(s, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: m }));
    };
    try {
      const target = new URL(url, "http://localhost").searchParams.get("url");
      if (!target) return json(400, "url gerekli");
      const method = req.method === "POST" ? "POST" : "GET";
      const chunks: Buffer[] = [];
      for await (const ch of req) chunks.push(ch as Buffer);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      let u = new URL(target);
      let r: Response | undefined;
      for (let i = 0; i < 5; i++) {
        if (!/^https?:$/.test(u.protocol)) return json(502, "Yalnızca http/https");
        if (u.username || u.password) return json(502, "Kimlik bilgili URL yasak");
        if (u.port && !["80", "443"].includes(u.port)) return json(502, "Yalnızca 80/443 portu");
        const host = u.hostname.replace(/^\[|\]$/g, "");
        const ips = net.isIP(host) ? [host] : (await lookup(host, { all: true })).map((x) => x.address);
        if (!ips.length || ips.some(privateIp)) return json(502, "İç ağ adresleri yasak");
        const headers: Record<string, string> = { "user-agent": "Mozilla/5.0 SentezAjan", accept: String(req.headers.accept ?? "*/*") };
        if (method === "POST" && body) headers["content-type"] = String(req.headers["content-type"] ?? "application/octet-stream");
        const auth = req.headers["x-proxy-authorization"];
        if (auth) headers.authorization = Array.isArray(auth) ? auth[0]! : auth;
        r = await fetch(u, { method, redirect: "manual", signal: AbortSignal.timeout(15_000), headers, body: method === "POST" ? body : undefined });
        const loc = r.headers.get("location");
        if (r.status >= 300 && r.status < 400 && loc) {
          u = new URL(loc, u);
          delete headers.authorization;
          continue;
        }
        break;
      }
      if (!r) return json(502, "Yönlendirme sınırı aşıldı");
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > PROXY_MAX) return json(413, "Yanıt 5 MB'tan büyük");
      res.writeHead(r.status, { "content-type": r.headers.get("content-type") ?? "application/octet-stream", "x-final-url": u.href });
      res.end(buf);
    } catch (e) {
      json(502, String((e as Error)?.message ?? e));
    }
  };
  return {
    name: "dev-proxy",
    configureServer: (s) => void s.middlewares.use(mw),
    configurePreviewServer: (s) => void s.middlewares.use(mw),
  };
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), isolateRunner(), nimProxy(), devProxy()],
  optimizeDeps: { exclude: ["@wasmer/sdk"] },
  worker: { format: "es" },
  build: {
    rollupOptions: { input: { main: path.resolve(__dirname, "index.html"), runner: path.resolve(__dirname, "runner.html"), runnerAgent: path.resolve(__dirname, "runner-agent.html") } },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
