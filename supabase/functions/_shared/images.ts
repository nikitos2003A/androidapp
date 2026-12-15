export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
export const reply = (status: number, data: object = {}) =>
  Response.json(data, { status, headers: cors });
const maxBytes = 14100000;
export async function read(req: Request) {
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
export async function render(
  input: Record<string, unknown>,
  reserve: () => Promise<Response | undefined>,
) {
  const { mode, prompt, reference, example } = input;
  const pair = mode === "reference" && example !== undefined;
  if (
    typeof mode !== "string" ||
    !["text", "reference"].includes(mode) ||
    typeof prompt !== "string" ||
    (!pair && !prompt.trim()) ||
    prompt.length > 3000
  )
    return reply(400);
  const sizes: Record<string, string> = {
    "1:1": "1024x1024",
    "2:3": "1024x1536",
    "3:2": "1536x1024",
    "9:16": "1024x1536",
    "16:9": "1536x1024",
  };
  const ratio = input.ratio ?? "1:1";
  if (typeof ratio !== "string" || !Object.hasOwn(sizes, ratio))
    return reply(400);
  const edit = mode === "reference";
  const key = Deno.env.get("NYXOS_API_KEY")?.trim();
  if (!key) return reply(503);
  const options = {
    model: Deno.env.get("NYXOS_IMAGE_MODEL") || "gpt-image-2.6-sunburst",
    prompt: pair
      ? [
          "Редактируй только первое изображение. Сохрани его главный объект, идентичность и узнаваемые детали. Второе изображение используй только как пример желаемого результата. Перенеси его визуальный стиль, свет, цвета и обработку с учётом пожеланий пользователя. Верни одну цельную картинку без коллажа и сравнения до и после.",
          prompt.trim(),
        ]
          .filter(Boolean)
          .join("\n")
      : prompt.trim(),
    size: sizes[ratio],
  };
  if (ratio !== "1:1")
    options.prompt +=
      "\nФормат кадра " +
      ratio +
      ". Оставь все важные детали в центре с запасом по краям для кадрирования.";
  let body: FormData | string;
  const headers = new Headers({ Authorization: "Bearer " + key });
  if (edit) {
    const form = new FormData();
    for (const [k, v] of Object.entries(options)) form.append(k, v);
    form.append("n", "1");
    try {
      const images = pair ? [reference, example] : [reference];
      for (const [index, data] of images.entries()) {
        if (typeof data !== "string") return reply(400);
        if (data.length > 6990508) return reply(413);
        const ext = format(data);
        if (!ext) return reply(415);
        const raw = atob(data);
        if (raw.length < 64 || raw.length > 5242880) return reply(413);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        form.append(
          pair ? "image[]" : "image",
          new Blob([bytes], { type: "image/" + ext }),
          (index === 0 ? "source." : "example.") + ext,
        );
      }
      body = form;
    } catch {
      return reply(400);
    }
  } else {
    if (reference !== undefined || example !== undefined) return reply(400);
    headers.set("Content-Type", "application/json");
    body = JSON.stringify({ ...options, n: 1 });
  }
  try {
    const refusal = await reserve();
    if (refusal) return refusal;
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
}
