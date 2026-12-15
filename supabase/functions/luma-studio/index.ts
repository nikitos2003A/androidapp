import { createClient } from "npm:@supabase/supabase-js@2.95.3";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (status: number, data: object = {}) =>
  Response.json(data, { status, headers: cors });
const maxBytes = 7200000;
async function read(req: Request) {
  if (!req.body || Number(req.headers.get("content-length")) > maxBytes)
    return null;
  const reader = req.body.getReader(),
    decoder = new TextDecoder();
  let size = 0,
    text = "";
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.length;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}
const format = (s: string) =>
  s.startsWith("/9j/")
    ? "jpeg"
    : s.startsWith("iVBORw0KGgo")
      ? "png"
      : s.startsWith("UklGR") && s.slice(12, 16) === "RUJQ"
        ? "webp"
        : "";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply(405);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return reply(415);
  const input = await read(req).catch(() => null);
  if (!input) return reply(413);
  const { mode, prompt, reference } = input;
  if (
    !["text", "reference"].includes(mode) ||
    typeof prompt !== "string" ||
    !prompt.trim() ||
    prompt.length > 3000
  )
    return reply(400);
  const edit = mode === "reference";
  const key = Deno.env.get("NYXOS_API_KEY")?.trim();
  if (!key) return reply(503);
  const options = {
    model: Deno.env.get("NYXOS_IMAGE_MODEL") || "gpt-image-2.6-sunburst",
    prompt: prompt.trim(),
    size: "1024x1024",
  };
  let body: FormData | string;
  const headers = new Headers({ Authorization: "Bearer " + key });
  if (edit) {
    if (typeof reference !== "string" || reference.length > 6990508)
      return reply(400);
    const ext = format(reference);
    if (!ext) return reply(415);
    try {
      const raw = atob(reference);
      if (raw.length < 64 || raw.length > 5242880) return reply(413);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const form = new FormData();
      for (const [k, v] of Object.entries(options)) form.append(k, v);
      form.append("n", "1");
      form.append(
        "image",
        new Blob([bytes], { type: "image/" + ext }),
        "reference." + ext,
      );
      body = form;
    } catch {
      return reply(400);
    }
  } else {
    if (reference) return reply(400);
    headers.set("Content-Type", "application/json");
    body = JSON.stringify({ ...options, n: 1 });
  }
  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );
    const { data, error } = await admin.rpc("luma_reserve", {
      uid: "00000000-0000-0000-0000-000000000000",
      category: "image",
    });
    if (error) return reply(500);
    if (!data) return reply(429, { reason: "quota" });
    const res = await fetch(
      "https://api.nyxos.shop/v1/images/" + (edit ? "edits" : "generations"),
      {
        method: "POST",
        headers,
        body,
        redirect: "error",
        signal: AbortSignal.timeout(130000),
      },
    );
    if (!res.ok) {
      const failure = await res.json().catch(() => null);
      const type = failure?.error?.type;
      return reply(
        [400, 402, 403, 429, 503].includes(res.status) ? res.status : 502,
        {
          reason: "provider",
          status: res.status,
          type:
            typeof type === "string" && /^[a-z_]{1,60}$/.test(type)
              ? type
              : undefined,
        },
      );
    }
    const item = (await res.json()).data?.[0];
    if (typeof item?.url === "string" && item.url.startsWith("https://"))
      return reply(200, { uri: item.url });
    const raw = item?.b64_json;
    if (typeof raw === "string" && raw.length <= 24000000 && format(raw))
      return reply(200, {
        uri: "data:image/" + format(raw) + ";base64," + raw,
      });
    return reply(502);
  } catch (e) {
    return reply(e instanceof Error && e.name === "TimeoutError" ? 504 : 502);
  }
});
