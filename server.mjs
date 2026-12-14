import { accounts } from "./accounts.mjs";
// Keep provider credentials on the server.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
const base = "https://api.nyxos.shop/v1";
const validText = (s, max) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= max;

export function createLumaServer({
  token = process.env.NYXOS_API_KEY,
  request = fetch,
  database = ":memory:",
  publicSignup = process.env.LUMA_PUBLIC_SIGNUP === "true",
  chatLimit = Number(process.env.LUMA_CHAT_DAILY ?? 100),
  imageLimit = Number(process.env.LUMA_IMAGE_DAILY ?? 5),
} = {}) {
  const users = accounts(database);
  const origin = process.env.WEB_ORIGIN || "http://localhost:8081";
  const server = createServer(async (req, res) => {
    function reply(status, data = {}) {
      if (res.destroyed) return;
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      });
      res.end(JSON.stringify(data));
    }
    if (req.method === "GET" && req.url === "/health")
      return reply(200, { status: "ok" });
    if (
      req.method === "POST" &&
      req.url === "/register" &&
      !publicSignup &&
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        req.socket.remoteAddress,
      )
    )
      return reply(403);
    if (req.headers.origin && req.headers.origin !== origin) return reply(403);
    if (req.method === "OPTIONS") return reply(204);
    if (
      req.method !== "POST" ||
      ![
        "/chat",
        "/images",
        "/register",
        "/login",
        "/profile",
        "/logout",
      ].includes(req.url)
    )
      return reply(404);
    if (!req.headers["content-type"]?.startsWith("application/json"))
      return reply(415);
    const image = req.url === "/images";
    const task = new AbortController();
    res.on("close", () => task.abort());
    const timer = setTimeout(() => task.abort(), image ? 150000 : 55000);
    try {
      const chunks = [];
      let size = 0;
      for await (const part of req) {
        size += part.length;
        if (size > 600000) return reply(413);
        chunks.push(part);
      }
      let input;
      try {
        input = JSON.parse(Buffer.concat(chunks).toString());
      } catch {
        return reply(400);
      }
      if (!image && req.url !== "/chat")
        return await users.handle(req, input, reply);
      if (!users.lookup(req)) return reply(401, { error: "session" });
      if (!token?.trim()) return reply(503);
      let body;
      if (image) {
        if (!validText(input?.prompt, 3000)) return reply(400);
        body = {
          model: process.env.NYXOS_IMAGE_MODEL || "gpt-image-2.6-sunburst",
          prompt: input.prompt.trim(),
          n: 1,
          size: "1024x1024",
        };
      } else {
        const messages = input?.messages;
        if (
          !Array.isArray(messages) ||
          !messages.length ||
          messages.length > 16 ||
          messages.at(-1)?.role !== "user" ||
          messages.some(
            (m) =>
              !["assistant", "user"].includes(m?.role) ||
              !validText(m.content, 8000),
          )
        )
          return reply(400);
        const system =
          "You are Luma. Reply in the language of the user. Do not claim to control devices. For image creation direct users to Generate image on the home screen." +
          (input.voice === true
            ? " Answer conversationally in a few short sentences without markdown."
            : "");
        body = {
          model: process.env.NYXOS_CHAT_MODEL || "claude-haiku-4-5-20251001",
          messages: [
            { role: "system", content: system },
            ...messages.map(({ role, content }) => ({ role, content })),
          ],
          max_tokens: input.voice === true ? 350 : 1000,
        };
      }
      if (
        !users.reserve(image ? "image" : "chat", image ? imageLimit : chatLimit)
      )
        return reply(429, { error: "Daily request limit reached" });
      const response = await request(
        base + (image ? "/images/generations" : "/chat/completions"),
        {
          method: "POST",
          redirect: "error",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          signal: task.signal,
        },
      );
      if (!response.ok)
        return reply(
          [401, 403, 429, 402].includes(response.status)
            ? response.status
            : 502,
          { error: "Provider unavailable" },
        );
      const result = await response.json();
      if (!image) {
        const text = result.choices?.[0]?.message?.content;
        if (validText(text, 8000)) return reply(200, { text: text.trim() });
      } else {
        const item = result.data?.[0];
        if (validText(item?.url, 16384) && item.url.startsWith("https://"))
          return reply(200, { uri: item.url });
        if (validText(item?.b64_json, 24000000)) {
          const b = item.b64_json;
          const mime = b.startsWith("/9j/")
            ? "jpeg"
            : b.startsWith("UklGR")
              ? "webp"
              : b.startsWith("iVBOR")
                ? "png"
                : null;
          if (mime)
            return reply(200, { uri: "data:image/" + mime + ";base64," + b });
        }
      }
      reply(502);
    } catch {
      reply(task.signal.aborted ? 504 : 502);
    } finally {
      clearTimeout(timer);
    }
  });
  server.once("close", users.close);
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  createLumaServer({ database: process.env.LUMA_DB || "luma.sqlite" }).listen(
    8787,
    process.env.HOST || "127.0.0.1",
    () => console.log("Luma API listening on port 8787"),
  );
