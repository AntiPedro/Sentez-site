// NIM proxy (Vercel Edge): /nim-api/* → https://integrate.api.nvidia.com/v1/*
// NVIDIA NIM yalnızca build.nvidia.com origin'ine CORS izni verir; tarayıcıdan
// doğrudan çağrılamaz. Yanıt akışı (SSE) aynen geçirilir.
const NIM = "https://integrate.api.nvidia.com/v1";

export const config = { runtime: "edge" };

export default async (req: Request): Promise<Response> => {
  try {
    const url = new URL(req.url);
    // Hem orijinal (/nim-api/...) hem doğrudan (/api/nim/...) yolu destekle.
    const path = url.pathname
      .replace(/^\/nim-api\/?/, "")
      .replace(/^\/api\/nim\/?/, "")
      .replace(/^\/+/, "");
    const headers: Record<string, string> = {};
    const auth = req.headers.get("authorization");
    if (auth) headers.authorization = auth;
    const ct = req.headers.get("content-type");
    if (ct) headers["content-type"] = ct;
    const body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.text();
    const res = await fetch(`${NIM}/${path}${url.search}`, { method: req.method, headers, body });
    return new Response(res.body, {
      status: res.status,
      headers: { "content-type": res.headers.get("content-type") ?? "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String((e as Error)?.message ?? e) }), {
      status: 502,
      headers: { "content-type": "application/json" },
    });
  }
};