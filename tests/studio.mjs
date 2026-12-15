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
