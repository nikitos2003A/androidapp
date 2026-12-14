const local = fetch;
globalThis.fetch = async (url, options) => {
  if (url.endsWith("/responses"))
    return Response.json({
      output: [{ content: [{ type: "output_text", text: "Hi" }] }],
    });
  if (options.body.get("file").size === 4)
    return Response.json({ text: "Test" });
  throw Error();
};
process.env.OPENAI_API_KEY = "mock";
await import("../server.mjs");
const data = new FormData();
data.append("file", new Blob(["test"]), "test.webm");
for (let [path, body, want] of [
  [
    "chat",
    JSON.stringify({ messages: [{ role: "user", content: "hi" }] }),
    "Hi",
  ],
  ["transcribe", data, "Test"],
]) {
  const response = await local("http://127.0.0.1:8787/" + path, {
    method: "POST",
    body,
  });
  if ((await response.json()).text !== want) throw Error(path);
  console.log(path, "ok");
}
process.exit();
