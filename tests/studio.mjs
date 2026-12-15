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
  const source = readFileSync(
    new URL("../supabase/functions/luma-studio/index.ts", import.meta.url),
    "utf8",
  ).replace(/^import .*?;/, "");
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
