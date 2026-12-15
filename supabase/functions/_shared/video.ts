import { reply } from "./images.ts";
const model = "gpt-6.3-astra";
const instructions = `You are a professional motion designer. Return ONLY compact JSON for an original 6 second portrait vector animation, no markdown. Respect the user's story, language and palette. Never return code or URLs. Only original fictional subjects, no public figures, recognizable copyrighted characters, nudity or sexual content. For disallowed requests return {"blocked":true}.
Schema example showing syntax (invent a much richer scene):
{"story":"One short sentence in user's language","sky":["#093344","#ffbb66"],"layers":[{"keys":[[360,640,1,0,1],[440,550,1.1,10,1]],"shapes":[{"fill":"#ffee88","oval":[0,0,80,80]},{"fill":"#ffffff","path":[[0,-60],[40,20],[-40,20]]}]}]}
Canvas 720x1280, y down, vertical gradient sky. Draw layers back to front. Aim for 7-14 layers, 25-50 shapes total. For each layer keys are evenly spaced [x,y,scale,rotationDegrees,opacity] transforms, one for stationary or 2-6 for motion over the whole movie. Coordinates LOCAL to the layer origin. Group moving parts coherently. Use natural easing, readable silhouettes, deliberate anticipation and follow-through, atmospheric depth, shadows, highlights, near and far layers moving at different speeds. At least three visibly moving layers with clear changes across the shot. Use one continuous composition. All colors #RRGGBB. Optional shape alpha from 0 to 1. Shape must have fill and either oval [centerX,centerY,radiusX,radiusY] or path [[startX,startY],[x,y],[controlX,controlY,endX,endY],...] automatically closed, 2 numbers for line, 4 quadratic or 6 cubic. No other shape types. No text. Keep inside 4200 tokens.`;
function vector(x: unknown, sizes: number[]) {
  return (
    Array.isArray(x) &&
    sizes.includes(x.length) &&
    x.every((v) => Number.isFinite(v) && Math.abs(v) <= 8192)
  );
}
function color(c: unknown) {
  return typeof c === "string" && /^#[a-f0-9]{6}$/i.test(c);
}
export function validScene(obj: unknown) {
  if (!obj || typeof obj !== "object") return false;
  const s = obj as Record<string, unknown>;
  if (
    typeof s.story !== "string" ||
    s.story.length > 600 ||
    !Array.isArray(s.sky) ||
    s.sky.length !== 2 ||
    !s.sky.every(color) ||
    !Array.isArray(s.layers) ||
    s.layers.length < 2 ||
    s.layers.length > 40
  )
    return false;
  let animated = false,
    total = 0;
  for (const layer of s.layers) {
    if (
      !Array.isArray(layer?.keys) ||
      !layer.keys.length ||
      layer.keys.length > 15 ||
      !Array.isArray(layer.shapes) ||
      !layer.shapes.length
    )
      return false;
    for (const key of layer.keys) {
      if (
        !vector(key, [5]) ||
        key[2] < 0 ||
        key[2] > 10 ||
        key[4] < 0 ||
        key[4] > 1
      )
        return false;
      if (key.some((v: number, i: number) => v !== layer.keys[0][i]))
        animated = true;
    }
    for (const shape of layer.shapes) {
      if (
        ++total > 180 ||
        !color(shape?.fill) ||
        (shape.alpha != null &&
          (!Number.isFinite(shape.alpha) || shape.alpha < 0 || shape.alpha > 1))
      )
        return false;
      if (shape.oval != null) {
        if (
          shape.path != null ||
          !vector(shape.oval, [4]) ||
          shape.oval[2] <= 0 ||
          shape.oval[3] <= 0
        )
          return false;
      } else if (
        !Array.isArray(shape.path) ||
        shape.path.length < 2 ||
        shape.path.length > 90 ||
        !vector(shape.path[0], [2]) ||
        !shape.path.every((p: unknown) => vector(p, [2, 4, 6]))
      )
        return false;
    }
  }
  return animated;
}
export async function video(
  input: Record<string, unknown>,
  reserve: () => Promise<Response | undefined>,
) {
  const prompt = input.prompt;
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 1200)
    return reply(400);
  const key = Deno.env.get("NYXOS_API_KEY")?.trim();
  if (!key) return reply(503);
  const refused = await reserve();
  if (refused) return refused;
  try {
    const response = await fetch("https://api.nyxos.shop/v1/chat/completions", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(125000),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: instructions.replace(
              "6 second",
              String(input.seconds ?? 6) + " second",
            ),
          },
          { role: "user", content: prompt.trim() },
        ],
        max_completion_tokens: 8000,
        stream: false,
      }),
    });
    if (!response.ok)
      return reply(502, { reason: "provider", status: response.status });
    const result = await response.json();
    const content = result.choices?.[0]?.message?.content;
    if (typeof content !== "string" || content.length > 100000)
      return reply(502, { reason: "scene" });
    const scene = JSON.parse(
      content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1),
    );
    if (scene?.blocked) return reply(422, { reason: "blocked" });
    if (!validScene(scene)) return reply(502, { reason: "scene" });
    return reply(200, { model: "GPT-6.3-Astra", scene });
  } catch (e) {
    return reply(e instanceof Error && e.name === "TimeoutError" ? 504 : 502);
  }
}
