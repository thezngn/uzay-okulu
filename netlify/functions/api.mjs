// Bulut yedeği: ilerleme (JSON) ve ses kayıtları (WAV) aile anahtarıyla saklanır.
// Anahtar "x-aile" başlığıyla gelir; anahtarı bilmeyen hiçbir veriye erişemez.
import { getStore } from "@netlify/blobs";

const KEY_RE = /^[A-Za-z0-9_-]{20,64}$/;
const MAX_STATE = 1_500_000;  // ~1,5 MB
const MAX_CLIP = 3_000_000;   // ~3 MB

const json = (o, status = 200) =>
  new Response(JSON.stringify(o), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export default async (req) => {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\//, "");
  const k = req.headers.get("x-aile") || "";
  if (!KEY_RE.test(k)) return json({ error: "anahtar" }, 400);

  const store = getStore({ name: "uzay-okulu", consistency: "strong" });

  if (route === "state") {
    if (req.method === "GET") {
      const v = await store.get(`${k}/state`, { type: "json" });
      return v ? json(v) : json({ error: "yok" }, 404);
    }
    if (req.method === "PUT") {
      const t = await req.text();
      if (t.length > MAX_STATE) return json({ error: "çok büyük" }, 413);
      let o;
      try { o = JSON.parse(t); } catch { return json({ error: "json" }, 400); }
      if (!o || typeof o !== "object" || !o.settings) return json({ error: "biçim" }, 400);
      await store.setJSON(`${k}/state`, o);
      return json({ ok: true });
    }
  }

  if (route === "clips" && req.method === "GET") {
    const prefix = `${k}/clips/`;
    const { blobs } = await store.list({ prefix });
    return json({ clips: blobs.map((b) => decodeURIComponent(b.key.slice(prefix.length))) });
  }

  if (route === "clip") {
    const c = url.searchParams.get("c") || "";
    if (!c || c.length > 200) return json({ error: "kayıt adı" }, 400);
    const bk = `${k}/clips/${encodeURIComponent(c)}`;
    if (req.method === "GET") {
      const b = await store.get(bk, { type: "arrayBuffer" });
      return b
        ? new Response(b, { headers: { "content-type": "audio/wav", "cache-control": "no-store" } })
        : json({ error: "yok" }, 404);
    }
    if (req.method === "PUT") {
      const b = await req.arrayBuffer();
      if (b.byteLength > MAX_CLIP) return json({ error: "çok büyük" }, 413);
      await store.set(bk, b);
      return json({ ok: true });
    }
    if (req.method === "DELETE") {
      await store.delete(bk);
      return json({ ok: true });
    }
  }

  return json({ error: "yol" }, 404);
};

export const config = { path: "/api/*" };
