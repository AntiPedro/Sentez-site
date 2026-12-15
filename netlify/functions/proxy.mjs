// Ajan için güvenli web proxy'si. GET /api/proxy?url=... (Netlify; Vercel'e taşınabilir)
import { lookup } from "node:dns/promises";
import net from "node:net";

const MAX = 5 * 1024 * 1024;
const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,OPTIONS" };

const privateIp = (ip) => {
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return privateIp(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
};

async function check(u) {
  if (!/^https?:$/.test(u.protocol)) throw new Error("Yalnızca http/https");
  if (u.username || u.password) throw new Error("Kimlik bilgili URL yasak");
  if (u.port && !["80", "443"].includes(u.port)) throw new Error("Yalnızca 80/443 portu");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const ips = net.isIP(host) ? [host] : (await lookup(host, { all: true })).map((r) => r.address);
  if (!ips.length || ips.some(privateIp)) throw new Error("İç ağ adresleri yasak");
}

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
  const err = (s, m) => new Response(JSON.stringify({ error: m }), { status: s, headers: { ...H, "content-type": "application/json" } });
  try {
    const target = new URL(req.url).searchParams.get("url");
    if (!target) return err(400, "url gerekli");
    let u = new URL(target);
    const init = { method: req.method === "POST" ? "POST" : "GET", redirect: "manual", signal: AbortSignal.timeout(15000), headers: { "user-agent": "Mozilla/5.0 SentezAjan", accept: req.headers.get("accept") ?? "*/*" } };
    if (init.method === "POST") { init.body = await req.text(); const ct = req.headers.get("content-type"); if (ct) init.headers["content-type"] = ct; }
    const auth = req.headers.get("x-proxy-authorization");
    if (auth) init.headers.authorization = auth;
    let res;
    for (let i = 0; i < 5; i++) {
      await check(u);
      res = await fetch(u, init);
      const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) { u = new URL(loc, u); delete init.headers.authorization; continue; }
      break;
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length > MAX) return err(413, "Yanıt 5 MB'tan büyük");
    return new Response(buf, { status: res.status, headers: { ...H, "content-type": res.headers.get("content-type") ?? "application/octet-stream", "x-final-url": u.href } });
  } catch (e) {
    return err(502, String(e?.message ?? e));
  }
};
export const config = { path: "/api/proxy" };
