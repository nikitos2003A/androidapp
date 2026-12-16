import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCatalogHandler, decodeCover } from "../supabase/functions/luma-prompt-catalog/catalog.ts";

const photo = readFileSync(new URL("./prompt-catalog-cover.b64", import.meta.url), "utf8").trim();
const card = { id: "card", title: "Тест", prompt: "Тихое озеро", imageUrl: "", createdAt: "2026-12-16T00:00:00Z" };
function fixture() {
  const calls = [];
  const handle = createCatalogHandler({
    async authorize(token) {
      if (token === "outside") return 403;
      if (token === "invalid") return 401;
      return { id: token, isAdmin: token === "admin" };
    },
    async list(cursor) { calls.push(["list", cursor]); return { cards: [card], nextCursor: "3" }; },
    async create(member, draft) { calls.push(["create", member.id, draft]); return card; },
  });
  const request = (body, t = "member") => handle(new Request("https://test.example/catalog", {
    method: "POST", headers: { "content-type": "application/json", ...(t ? { authorization: `Bearer ${t}` } : {}) },
    body: JSON.stringify(body),
  }));
  return { request, handle, calls };
}
test("Unauthenticated, invalid, and nonmembers cannot list or create", async () => {
  const { request, calls } = fixture();
  for (const action of ["list", "create"]) {
    assert.equal((await request({ action }, "")).status, 401);
    assert.equal((await request({ action }, "invalid")).status, 401);
    assert.equal((await request({ action }, "outside")).status, 403);
  }
  assert.deepEqual(calls, []);
});
test("Members can paginate but only the admin can add a validated card", async () => {
  const { request, calls } = fixture();
  const r = await request({ action: "list", cursor: "12" });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await r.json(), { cards: [card], nextCursor: "3" });
  assert.equal((await request({ action: "list", cursor: "6,foo" })).status, 400);
  const fields = { action: "create", title: " Тест ", prompt: " Тихое озеро ", jpegBase64: photo };
  const denied = await request(fields);
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).code, "admin");
  assert.equal((await request(fields, "admin")).status, 201);
  assert.deepEqual(calls[0], ["list", 12]);
  assert.deepEqual(calls[1].slice(0, 2), ["create", "admin"]);
  assert.equal(calls[1][2].title, "Тест");
  assert.equal(calls[1][2].prompt, "Тихое озеро");
  assert.deepEqual(Buffer.from(calls[1][2].image), Buffer.from(photo, "base64"));
});
test("Invalid photo, external URLs, oversized dimensions, and empty prompt are rejected", async () => {
  const { request, calls } = fixture();
  const tooWide = Buffer.from(photo, "base64");
  const marker = tooWide.indexOf(Buffer.from([0xff, 0xc0]));
  assert.ok(marker > 0);
  tooWide.writeUInt16BE(1281, marker + 7);
  for (const jpegBase64 of ["https://example.test/cover.jpg", "/9j/AAAA", tooWide.toString("base64")]) {
    assert.equal(decodeCover(jpegBase64), undefined);
    assert.equal((await request({ action: "create", title: "A", prompt: "B", jpegBase64 }, "admin")).status, 422);
  }
  assert.equal((await request({ action: "create", title: "A", prompt: "   ", jpegBase64: photo }, "admin")).status, 400);
  assert.deepEqual(calls, []);
});
test("Payload size is enforced while reading the stream, without trusting Content-Length", async () => {
  const { request, calls } = fixture();
  const r = await request({ action: "create", jpegBase64: "a".repeat(2_020_000) }, "admin");
  assert.equal(r.status, 413);
  assert.deepEqual(calls, []);
});
test("A service failure does not leak data or credentials in its response", async () => {
  const h = createCatalogHandler({
    async authorize() { throw Error("secret upstream message"); },
    async list() { throw Error("unexpected"); },
    async create() { throw Error("unexpected"); },
  });
  const r = await h(new Request("https://test.example/catalog", { method: "POST", headers: { authorization: "Bearer mock" } }));
  assert.equal(r.status, 503);
  assert.deepEqual(await r.json(), { code: "unavailable" });
});
