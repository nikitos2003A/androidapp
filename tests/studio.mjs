import { test } from "node:test";
import assert from "node:assert/strict";
import { generate, imageData } from "../client.ts";
test("Reference size and format", () => {
  assert.throws(() => imageData("GIF"), /JPG/);
  assert.throws(() => imageData("A".repeat(6990509)), /5 МБ/);
  assert.match(imageData("/9j/").uri, /^data:image\/jpeg;/);
});
test("Guest generation only sends a reference in edit mode", async (t) => {
  const signal = new AbortController().signal;
  const post = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ uri: "https://example.org/result.png" }),
  );
  for (const mode of ["text", "reference"]) {
    assert.equal(
      await generate(mode, "Луна", "sample", signal),
      "https://example.org/result.png",
    );
    const req = post.mock.calls.at(-1).arguments[1];
    assert.deepEqual(req.headers, { "Content-Type": "application/json" });
    assert.deepEqual(JSON.parse(req.body), {
      mode,
      prompt: "Луна",
      ...(mode === "reference" ? { reference: "sample" } : {}),
    });
  }
  post.mock.mockImplementation(async () =>
    Response.json({ reason: "quota" }, { status: 429 }),
  );
  await assert.rejects(generate("text", "Луна", undefined, signal), /лимит/);
});
test("Two photos keep their roles and stay out of text requests", async (t) => {
  const signal = new AbortController().signal;
  const post = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ uri: "https://example.org/result.png" }),
  );
  await generate("reference", "", "original", signal, "target");
  await generate("text", "sun", "original", signal, "target");
  assert.deepEqual(
    post.mock.calls.map((call) => JSON.parse(call.arguments[1].body)),
    [
      {
        mode: "reference",
        prompt: "",
        reference: "original",
        example: "target",
      },
      { mode: "text", prompt: "sun" },
    ],
  );
});
test("Studio forwards source then example in one edit and validates before quota", async () => {
  const { readFileSync } = await import("node:fs");
  const { stripTypeScriptTypes } = await import("node:module");
  const source =
    readFileSync(
      new URL("../supabase/functions/_shared/images.ts", import.meta.url),
      "utf8",
    ).replace(/^export /gm, "") +
    readFileSync(
      new URL("../supabase/functions/luma-studio/index.ts", import.meta.url),
      "utf8",
    ).replace(/^import .*?;/gm, "");
  let handle,
    submitted,
    count = 0;
  const runtime = {
    serve: (fn) => {
      handle = fn;
    },
    env: { get: () => "test" },
  };
  const provider = async (url, { body }) => {
    assert.match(url, /images\/edits$/);
    submitted = body;
    return Response.json({ data: [{ url: "https://example.org/result.png" }] });
  };
  new Function("Deno", "createClient", "fetch", stripTypeScriptTypes(source))(
    runtime,
    () => ({
      rpc: async () => {
        count++;
        return { data: true };
      },
    }),
    provider,
  );
  const post = (value) =>
    handle(
      new Request("https://example.org", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(value),
      }),
    );
  const reference = readFileSync("screenshots/studio.png", "base64");
  const example = readFileSync("screenshots/generated.png", "base64");
  const input = { mode: "reference", prompt: "", reference, example };
  for (const invalid of [
    { reference: undefined },
    { example: "bad" },
    { example: "A".repeat(6990509) },
    { mode: "text", prompt: "test" },
  ])
    assert.ok((await post({ ...input, ...invalid })).status >= 400);
  assert.equal(count, 0);
  assert.equal((await post(input)).status, 200);
  const files = submitted.getAll("image[]");
  assert.equal(files.length, 2);
  assert.deepEqual(
    await Promise.all(
      files.map(async (file) =>
        Buffer.from(await file.arrayBuffer()).toString("base64"),
      ),
    ),
    [reference, example],
  );
  assert.match(submitted.get("prompt"), /первое изображение/);
  assert.equal(count, 1);
  assert.equal(
    (await post({ mode: "reference", reference, prompt: "снег" })).status,
    200,
  );
  assert.equal(submitted.getAll("image").length, 1);
  assert.equal(submitted.get("prompt"), "снег");
});
test("iOS requires membership, admin rights and an available credit", async () => {
  const { readFileSync } = await import("node:fs");
  const { stripTypeScriptTypes } = await import("node:module");
  const read = (name) =>
    readFileSync(
      new URL("../supabase/functions/" + name + ".ts", import.meta.url),
      "utf8",
    );
  const code =
    read("_shared/images").replace(/^export /gm, "") +
    read("luma-ios/index").replace(/^import .*?;/gm, "");
  let handle,
    member = null,
    credit = null,
    calls = [],
    providerStatus = 500;
  const runtime = {
    serve: (fn) => {
      handle = fn;
    },
    env: { get: () => "test" },
  };
  const client = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "member", email_confirmed_at: "yes" } },
      }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: member }) }),
      }),
    }),
    rpc: async (name, args) => {
      calls.push([name, args]);
      return { data: name === "luma_ios_debit" ? credit : true };
    },
  };
  new Function("Deno", "createClient", "fetch", stripTypeScriptTypes(code))(
    runtime,
    () => client,
    async () =>
      Response.json(
        { data: [{ url: "https://example.org/res.png" }] },
        { status: providerStatus },
      ),
  );
  const post = (action, auth = true) =>
    handle(
      new Request("https://example.org", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(auth ? { authorization: "Bearer test" } : {}),
        },
        body: JSON.stringify({
          action,
          mode: "text",
          prompt: "cloud",
          is_admin: true,
          uid: "other",
        }),
      }),
    );
  assert.equal((await post("me", false)).status, 401);
  assert.equal((await post("me")).status, 403);
  member = { is_admin: false, balance: 0 };
  for (const op of [
    "list",
    "create",
    "enroll",
    "set",
    "issue",
    "codes",
    "disable",
  ])
    assert.equal((await post(op)).status, 403);
  assert.equal(calls.length, 0);
  assert.equal((await post("generate")).status, 429);
  assert.deepEqual(calls[0], ["luma_ios_debit", { uid: "member" }]);
  credit = "ticket";
  assert.equal((await post("generate")).status, 502);
  assert.deepEqual(calls.at(-1), ["luma_ios_refund", { ticket: "ticket" }]);
  providerStatus = 200;
  assert.equal((await post("generate")).status, 200);
  assert.equal(calls.at(-1)[0], "luma_ios_debit");
  member.is_admin = true;
  assert.equal((await post("list")).status, 200);
  assert.deepEqual(calls.at(-1), [
    "luma_ios_manage_v2",
    { actor: "member", operation: "list" },
  ]);
});
test("Astra request uses text only and validates animated vector data before returning it", async () => {
  const { readFileSync } = await import("node:fs");
  const { stripTypeScriptTypes } = await import("node:module");
  const scene = JSON.parse(readFileSync("tests/movie.json", "utf8"));
  const code = readFileSync("supabase/functions/_shared/video.ts", "utf8")
    .replace(/^import .*?;/gm, "")
    .replace(/^export /gm, "");
  let hits = 0,
    charges = 0;
  const { video, validScene } = new Function(
    "Deno",
    "reply",
    "fetch",
    stripTypeScriptTypes(code) + "\nreturn {video,validScene}",
  )(
    { env: { get: () => "test" } },
    (status, data) => ({ status, data }),
    async (url, request) => {
      hits++;
      assert.equal(url, "https://api.nyxos.shop/v1/chat/completions");
      assert.equal(JSON.parse(request.body).model, "gpt-6.3-astra");
      return Response.json({
        choices: [{ message: { content: JSON.stringify(scene) } }],
      });
    },
  );
  const reserve = async () => {
    charges++;
  };
  assert.equal((await video({ prompt: " " }, reserve)).status, 400);
  assert.equal(charges, 0);
  assert.equal(
    (await video({ prompt: "boat" }, async () => ({ status: 429 }))).status,
    429,
  );
  assert.equal(hits, 0);
  const result = await video({ prompt: "boat" }, reserve);
  assert.equal(result.status, 200);
  assert.equal(result.data.model, "GPT-6.3-Astra");
  assert.equal(charges, 1);
  assert.equal(hits, 1);
  assert.equal(validScene({ ...scene, layers: [] }), false);
  scene.layers[0].keys[0][0] = Infinity;
  assert.equal(validScene(scene), false);
});
test("iOS image ratios reach Nyxos in both modes and reject unknown sizes before debit", async () => {
  const { readFileSync } = await import("node:fs");
  const { stripTypeScriptTypes } = await import("node:module");
  const src = readFileSync(
    "supabase/functions/_shared/images.ts",
    "utf8",
  ).replace(/^export /gm, "");
  let size = "",
    debits = 0;
  const render = new Function(
    "Deno",
    "fetch",
    stripTypeScriptTypes(src) + "\nreturn render",
  )({ env: { get: () => "test" } }, async (_, req) => {
    size =
      typeof req.body === "string"
        ? JSON.parse(req.body).size
        : req.body.get("size");
    return Response.json({ data: [{ url: "https://example.org/r.png" }] });
  });
  const reserve = async () => {
    debits++;
  };
  assert.equal(
    (await render({ mode: "text", prompt: "test", ratio: "4X" }, reserve))
      .status,
    400,
  );
  assert.equal(debits, 0);
  const photo = readFileSync("screenshots/studio.png", "base64");
  for (const [ratio, expected] of Object.entries({
    "1:1": "1024x1024",
    "2:3": "1024x1536",
    "3:2": "1536x1024",
    "9:16": "1024x1536",
    "16:9": "1536x1024",
  })) {
    for (const mode of ["text", "reference"]) {
      const r = await render(
        {
          mode,
          ratio,
          prompt: "test",
          reference: mode === "reference" ? photo : undefined,
        },
        reserve,
      );
      assert.equal(r.status, 200);
      assert.equal(size, expected);
    }
  }
});
test("Local animation and Astra charge the video balance only", async () => {
  const { readFileSync } = await import("node:fs");
  const { stripTypeScriptTypes } = await import("node:module");
  let handler,
    allowed = true,
    charges = 0;
  const code = ["_shared/images", "_shared/video", "luma-ios-video/index"]
    .map((s) =>
      readFileSync("supabase/functions/" + s + ".ts", "utf8")
        .replace(/^import .*?;/gm, "")
        .replace(/^export /gm, ""),
    )
    .join("\n");
  let succeeded;
  const lease = {
    eq: () => lease,
    gt: () => lease,
    lt: () => lease,
    select: () => lease,
    maybeSingle: async () => ({ data: { user_id: "a" } }),
  };
  const admin = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "a", email_confirmed_at: "yes" } },
      }),
    },
    from: () => ({
      update: () => lease,
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { video_balance: allowed ? 1 : 0 },
          }),
        }),
      }),
    }),
    rpc: async (name, args) => {
      if (name === "luma_ios_video_finish") {
        succeeded = args.succeeded;
        return { data: succeeded ? "id" : null };
      }
      assert.equal(name, "luma_ios_video_debit");
      assert.equal(args.uid, "a");
      charges++;
      return { data: allowed ? "ticket" : null };
    },
  };
  new Function("Deno", "createClient", "fetch", stripTypeScriptTypes(code))(
    { serve: (fn) => (handler = fn), env: { get: () => "test" } },
    () => admin,
    () => {
      throw Error("unexpected network call");
    },
  );
  const post = (payload) =>
    handler(
      new Request("https://example.org", {
        method: "POST",
        headers: {
          authorization: "Bearer test",
          "content-type": "application/json",
        },
        body: JSON.stringify(payload),
      }),
    );
  assert.equal((await post({ action: "photo", seconds: 20 })).status, 400);
  assert.equal(charges, 0);
  assert.equal((await post({ action: "photo", seconds: 3 })).status, 200);
  allowed = false;
  assert.equal((await post({ action: "photo", seconds: 6 })).status, 429);
  assert.equal((await post({ prompt: "sky", seconds: 10 })).status, 429);
  allowed = true;
  assert.equal((await post({ prompt: "sky", seconds: 6 })).status, 502);
  assert.equal(succeeded, false);
  assert.equal(charges, 2);
});
