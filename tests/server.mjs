import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createLumaServer } from "../server.mjs";
test("Nyxos proxy", async (t) => {
  const requests = [];
  let result,
    status = 200;
  const server = createLumaServer({
    token: "test-only",
    request: async (url, opts) => {
      requests.push({
        url,
        headers: opts.headers,
        body: JSON.parse(opts.body),
      });
      return Response.json(result, { status });
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  let session = "";
  const send = (path, input, origin = "http://localhost:8081") =>
    fetch("http://127.0.0.1:" + server.address().port + "/" + path, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + session,
        origin,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    });
  const chat = { messages: [{ role: "user", content: "Привет" }] };
  assert.equal((await send("chat", chat)).status, 401);
  const credentials = {
    email: "demo@example.org",
    name: "Иван",
    password: "example-only",
  };
  const registration = await (await send("register", credentials)).json();
  session = registration.session;
  assert.equal(registration.user.name, "Иван");
  assert.equal((await send("register", credentials)).status, 409);
  assert.equal((await send("profile", { name: "Тест" })).status, 200);
  await send("logout", {});
  assert.equal((await send("profile", {})).status, 401);
  assert.equal(
    (await send("login", { ...credentials, password: "different" })).status,
    401,
  );
  const login = await (await send("login", credentials)).json();
  assert.equal(login.user.name, "Тест");
  session = login.session;
  result = { choices: [{ message: { content: "Здравствуйте!" } }] };
  assert.deepEqual(await (await send("chat", chat)).json(), {
    text: "Здравствуйте!",
  });
  assert.equal(requests[0].url, "https://api.nyxos.shop/v1/chat/completions");
  assert.equal(requests[0].headers.Authorization, "Bearer test-only");
  assert.deepEqual(requests[0].body.messages.slice(1), chat.messages);
  await send("chat", { ...chat, voice: true });
  assert.match(requests[1].body.messages[0].content, /conversationally/);
  result = { data: [{ b64_json: "iVBORw0KGgo=" }] };
  assert.equal(
    (await (await send("images", { prompt: "Sky" })).json()).uri,
    "data:image/png;base64,iVBORw0KGgo=",
  );
  assert.equal(requests[2].url, "https://api.nyxos.shop/v1/images/generations");
  assert.equal(requests[2].body.prompt, "Sky");
  result = { data: [{ url: "https://example.com/image.png" }] };
  assert.equal(
    (await (await send("images", { prompt: "Sky" })).json()).uri,
    result.data[0].url,
  );
  result = { data: [{ url: "file:///invalid" }] };
  assert.equal((await send("images", { prompt: "Sky" })).status, 502);
  for (const code of [401, 402, 403, 429, 500]) {
    status = code;
    result = { error: "hidden provider details" };
    const response = await send("chat", chat);
    assert.equal(response.status, status === 500 ? 502 : code);
    assert.doesNotMatch(await response.text(), /hidden|test-only/);
  }
  const count = requests.length;
  assert.equal(
    (await send("chat", { messages: [{ role: "system", content: "no" }] }))
      .status,
    400,
  );
  assert.equal((await send("images", { prompt: "  " })).status, 400);
  assert.equal((await send("chat", chat, "https://example.com")).status, 403);
  assert.equal(requests.length, count);
});

test("Health, persistent sessions and daily limits across restarts", async (t) => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = await mkdtemp(join(tmpdir(), "luma-test-"));
  let server,
    base,
    session = "",
    requests = 0;
  const start = async (token) => {
    server = createLumaServer({
      database: join(dir, "test.sqlite"),
      token,
      chatLimit: 1,
      imageLimit: 0,
      request: async () => {
        requests++;
        return Response.json({ choices: [{ message: { content: "ok" } }] });
      },
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    base = "http://127.0.0.1:" + server.address().port;
  };
  const stop = async () => {
    server.close();
    await once(server, "close");
  };
  t.after(async () => {
    if (server.listening) await stop();
    await rm(dir, { recursive: true });
  });
  const send = (path, input) =>
    fetch(base + path, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + session,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    });
  const chat = { messages: [{ role: "user", content: "hi" }] };
  await start("");
  assert.deepEqual(await (await fetch(base + "/health")).json(), {
    status: "ok",
  });
  const registration = await (
    await send("/register", {
      name: "Иван",
      email: "demo@example.org",
      password: "example-only",
    })
  ).json();
  session = registration.session;
  assert.equal((await send("/chat", chat)).status, 503);
  await stop();
  await start("test-only");
  assert.equal((await (await send("/profile", {})).json()).user.name, "Иван");
  assert.equal((await send("/chat", chat)).status, 200);
  assert.equal((await send("/images", { prompt: "sky" })).status, 429);
  await stop();
  await start("test-only");
  assert.equal((await send("/chat", chat)).status, 429);
  assert.equal(requests, 1);
});
