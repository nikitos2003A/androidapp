// Local development only. Node 22+.
import { createServer } from "node:http";
const token = process.env.OPENAI_API_KEY;
if (!token) throw Error("Set OPENAI_API_KEY on the server");
const origin = process.env.WEB_ORIGIN || "http://localhost:8081";
async function call(endpoint, body, json = false) {
  const result = await fetch("https://api.openai.com/v1/" + endpoint, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      ...(json ? { "Content-Type": "application/json" } : {}),
    },
    body: json ? JSON.stringify(body) : body,
    signal: AbortSignal.timeout(40000),
  });
  if (!result.ok) throw Error();
  return result.json();
}
createServer(async (req, res) => {
  function reply(status, data = {}) {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    });
    res.end(JSON.stringify(data));
  }
  if (req.headers.origin && req.headers.origin !== origin) return reply(403);
  if (req.method === "OPTIONS") return reply(204);
  if (req.method !== "POST" || !["/chat", "/transcribe"].includes(req.url))
    return reply(404);
  try {
    const chunks = [];
    let size = 0;
    for await (const part of req) {
      size += part.length;
      if (size > 12000000) return reply(413);
      chunks.push(part);
    }
    const b = Buffer.concat(chunks);
    if (req.url === "/chat") {
      const { messages } = JSON.parse(b.toString());
      if (
        !Array.isArray(messages) ||
        !messages.length ||
        messages.length > 16 ||
        messages.some(
          (m) =>
            !["assistant", "user"].includes(m.role) ||
            typeof m.content !== "string" ||
            m.content.length > 8000,
        )
      )
        return reply(400);
      const data = await call(
        "responses",
        {
          model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
          store: false,
          instructions:
            "You are Luma. Answer concisely in the language of the user. You can only produce text. Do not claim to control devices or play audio.",
          input: messages.map(({ role, content }) => ({ role, content })),
          max_output_tokens: 700,
        },
        true,
      );
      const text = data.output
        .flatMap((x) => x.content || [])
        .filter((x) => x.type === "output_text")
        .map((x) => x.text)
        .join("\n");
      if (!text) throw Error();
      return reply(200, { text });
    }
    const file = (
      await new Response(b, {
        headers: { "Content-Type": req.headers["content-type"] || "" },
      }).formData()
    ).get("file");
    if (!(file instanceof File)) return reply(400);
    const form = new FormData();
    form.append("file", file);
    form.append("model", "gpt-4o-mini-transcribe");
    const { text } = await call("audio/transcriptions", form);
    reply(200, { text });
  } catch {
    reply(502, { error: "Request failed" });
  }
}).listen(8787, process.env.HOST || "127.0.0.1");
