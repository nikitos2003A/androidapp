import { test } from "node:test";
import assert from "node:assert/strict";
import { model, baseUrl, validSeconds, newTask, taskResult, videoUrl, nyxosContent, submitBody } from "../supabase/functions/luma-android-video/provider.ts";

test("Grok requests use the documented fixed-length, lower-cost 480p contract", () => {
  assert.equal(model, "grok-imagine-video-1.5");
  assert.deepEqual(submitBody("fire goat"), { model, prompt: "fire goat", resolution: "480p" });
  assert.equal(baseUrl, "https://api.nyxos.shop/v1/video/generations");
  assert.equal(validSeconds(8), true);
  for (const value of [0, "8", 5, 10, 11, null]) assert.equal(validSeconds(value), false);
});
test("accepts documented task IDs but not URLs or unsafe identifiers", () => {
  assert.equal(newTask({ task_id: "task_Aa123" }), "task_Aa123");
  assert.equal(newTask({ data: { task_id: "id123" } }), "id123");
  assert.equal(newTask({ id: "../video" }), undefined);
});
test("only a completed task with a playable HTTPS URL is returned as a success", () => {
  const url = "https://cdn.example.com/clip.mp4?token=short";
  assert.deepEqual(taskResult({ status: "completed", url }), { status: "completed", url });
  assert.deepEqual(taskResult({ data: { status: "SUCCESS", video_url: url } }), { status: "completed", url });
  assert.deepEqual(taskResult({ data: { status: "IN_PROGRESS" } }), { status: "in_progress" });
  assert.deepEqual(taskResult({ status: "FAILURE" }), { status: "failed" });
  assert.equal(taskResult({ status: "completed", content: "Text about a video" }), undefined);
  for (const value of ["http://cdn.example.com/a", "https://127.0.0.1/a", "https://api.nyxos.shop/private", "https://user:pass@cdn.example.com/a"])
    assert.equal(videoUrl(value), undefined);
});

test("Grok completed task accepts its own protected MP4 URL, never another task's URL", () => {
  const id = "task_123";
  const url = nyxosContent(id);
  assert.equal(url, "https://api.nyxos.shop/v1/videos/task_123/content");
  assert.equal(nyxosContent("../other"), undefined);
  const result = (result_url) => ({ data: { task_id: id, status: "SUCCESS", result_url } });
  assert.deepEqual(taskResult(result(url), id), { status: "completed", url });
  assert.equal(taskResult(result(url), "task_456"), undefined);
  assert.equal(taskResult(result(url + "?token=123"), id), undefined);
  assert.equal(taskResult(result(url.replace("/content", "/private")), id), undefined);
});

test("Edge Function submits Grok, checks status and streams only the owner's MP4", async (t) => {
  const { readFile } = await import("node:fs/promises");
  const { stripTypeScriptTypes } = await import("node:module");
  const id = "550e8400-e29b-41d4-a716-446655440000", providerId = "task_123";
  const clip = nyxosContent(providerId);
  let balanceStarts = 0, downloads = 0, job, handler;
  const file = (name) => readFile(new URL("../supabase/functions/luma-android-video/" + name, import.meta.url), "utf8");
  const data = (source) => "data:text/javascript;base64," + Buffer.from(source).toString("base64");
  const providerModule = data(stripTypeScriptTypes(await file("provider.ts")));
  const admin = {
    auth: { getUser: async (id) => ({ data: { user: { id, email_confirmed_at: "yes" } } }) },
    rpc: async (name, args) => {
      if (name.endsWith("_start")) {
        assert.equal(args.clip_seconds, 8);
        ++balanceStarts;
        job = { id, user_id: args.owner_id, seconds: 8, status: "starting", created_at: new Date().toISOString() };
        return { data: { job } };
      }
      assert.equal(args.owner_id, job.user_id);
      job = { ...job, status: args.final_status, url: args.result_url };
      return { data: true };
    },
    from: (table) => {
      let userId, changes;
      return {
        select() { return this; }, order() { return this; }, limit() { return this; },
        eq(key, value) { if (key === "user_id") userId = value; return this; },
        lt() { return this; }, in() { return this; },
        update(update) { changes = update; return this; },
        async maybeSingle() {
          if (table === "luma_ios_members") return { data: { user_id: userId } };
          if (job?.user_id !== userId) return { data: null };
          return { data: changes ? { id } : job };
        },
        async single() { job = { ...job, ...changes }; return { data: job }; },
      };
    },
  };
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.headers.Authorization, "Bearer provider-secret");
    assert.equal(opts.redirect, "error");
    if (url === baseUrl) {
      assert.deepEqual(JSON.parse(opts.body), { model, prompt: "fire goat", resolution: "480p" });
      return Response.json({ task_id: providerId, status: "queued" });
    }
    if (url === baseUrl + "/" + providerId)
      return Response.json({ data: { task_id: providerId, status: "SUCCESS", result_url: clip } });
    assert.equal(url, clip);
    assert.equal(opts.headers.Range, "bytes=0-8");
    ++downloads;
    return new Response("mockvideo", { status: 206, headers: { "content-type": "video/mp4", "content-range": "bytes 0-8/9" } });
  });
  const globals = { admin, serve: (fn) => { handler = fn; } };
  const key = Symbol.for("luma.android-video.test");
  globalThis[key] = globals;
  try {
    const source = (await file("index.ts"))
      .replace(/import \{ createClient \}[^\n]+/, 'const createClient = () => globalThis[Symbol.for("luma.android-video.test")].admin;')
      .replace('"./provider.ts"', JSON.stringify(providerModule));
    await import(data('const Deno = { serve: globalThis[Symbol.for("luma.android-video.test")].serve, env: { get: () => "provider-secret" } };\n' + stripTypeScriptTypes(source)));
    const post = (body) => handler(new Request("https://studio.example.com", {
      method: "POST", headers: { authorization: "Bearer alice", "content-type": "application/json" }, body: JSON.stringify(body),
    }));
    assert.equal((await post({ action: "start", prompt: "fire goat", seconds: 5 })).status, 409);
    assert.equal(balanceStarts, 0);
    assert.equal((await (await post({ action: "start", prompt: "fire goat", seconds: 8 })).json()).job.status, "queued");
    assert.equal(balanceStarts, 1);
    assert.deepEqual((await (await post({ action: "status" })).json()).job, { id, seconds: 8, status: "completed", protected: true });
    const get = (user) => handler(new Request("https://studio.example.com?content=" + id, {
      headers: { authorization: "Bearer " + user, range: "bytes=0-8" },
    }));
    assert.equal((await get("bob")).status, 404);
    assert.equal(downloads, 0);
    const media = await get("alice");
    assert.equal(media.status, 206);
    assert.equal(media.headers.get("content-range"), "bytes 0-8/9");
    assert.equal(await media.text(), "mockvideo");
    assert.equal(downloads, 1);
  } finally { delete globalThis[key]; }
});
