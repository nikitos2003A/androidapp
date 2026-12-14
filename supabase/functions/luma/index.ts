import { createClient } from "npm:@supabase/supabase-js@2.95.3";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (status: number, data: unknown = {}) =>
  Response.json(data, { status, headers: cors });
const valid = (s: unknown, n: number) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= n;
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply(405);
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return reply(401);
  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const {
      data: { user },
      error,
    } = await admin.auth.getUser(auth.slice(7));
    if (error || !user || user.is_anonymous || !user.email_confirmed_at)
      return reply(401);
    const key = Deno.env.get("NYXOS_API_KEY");
    if (!key) return reply(503);
    const path = new URL(req.url).pathname.split("/").pop();
    if (path !== "images" && path !== "chat") return reply(404);
    const image = path === "images";
    if (Number(req.headers.get("content-length")) > 600000) return reply(413);
    const input = await req.json().catch(() => null);
    let body;
    if (image) {
      if (!valid(input?.prompt, 3000)) return reply(400);
      body = {
        prompt: input.prompt,
        model: Deno.env.get("NYXOS_IMAGE_MODEL") || "gpt-image-2.6-sunburst",
        size: "1024x1024",
        n: 1,
      };
    } else {
      const m = input?.messages;
      if (
        !Array.isArray(m) ||
        !m.length ||
        m.length > 16 ||
        m.at(-1)?.role !== "user" ||
        m.some(
          (x) =>
            !["assistant", "user"].includes(x?.role) || !valid(x.content, 8000),
        )
      )
        return reply(400);
      const model =
        input.model === "deepseek-v4.1-flash"
          ? input.model
          : "claude-haiku-4-5-20251001";
      body = {
        model,
        stream: !input.voice,
        max_tokens: input.voice ? 350 : 1000,
        messages: [
          {
            role: "system",
            content:
              "You are Luma. Reply in the user language." +
              (input.voice
                ? " Answer in short spoken sentences without markdown."
                : ""),
          },
          ...m.map(({ role, content }) => ({ role, content })),
        ],
      };
    }
    const { data: allowed, error: limit } = await admin.rpc("luma_reserve", {
      uid: user.id,
      category: image ? "image" : "chat",
    });
    if (limit) return reply(500);
    if (!allowed) return reply(429);
    const result = await fetch(
      "https://api.nyxos.shop/v1/" +
        (image ? "images/generations" : "chat/completions"),
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        redirect: "error",
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(image ? 115000 : 50000),
      },
    );
    if (!result.ok)
      return reply([402, 429].includes(result.status) ? result.status : 502);
    if (
      !image &&
      result.headers.get("content-type")?.includes("text/event-stream")
    )
      return new Response(result.body, {
        headers: { ...cors, "Content-Type": "text/event-stream" },
      });
    const json = await result.json();
    if (!image) {
      const text = json.choices?.[0]?.message?.content;
      return valid(text, 8000) ? reply(200, { text }) : reply(502);
    }
    const item = json.data?.[0];
    if (item?.url?.startsWith("https://")) return reply(200, { uri: item.url });
    const raw = item?.b64_json;
    if (!valid(raw, 24000000)) return reply(502);
    const ext = raw.startsWith("iVBOR")
      ? "png"
      : raw.startsWith("/9j/")
        ? "jpeg"
        : raw.startsWith("UklGR")
          ? "webp"
          : "";
    if (!ext) return reply(502);
    const store = admin.storage.from("luma-images");
    const file = user.id + "/" + crypto.randomUUID() + "." + ext;
    const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    const upload = await store.upload(file, bytes, {
      contentType: "image/" + ext,
    });
    if (upload.error) return reply(502);
    const signed = await store.createSignedUrl(file, 3600);
    return signed.data
      ? reply(200, { uri: signed.data.signedUrl })
      : reply(502);
  } catch {
    return reply(502);
  }
});
