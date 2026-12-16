import { test } from "node:test";
import assert from "node:assert/strict";
import { model, baseUrl, validSeconds, newTask, taskResult, videoUrl } from "../supabase/functions/luma-android-video/provider.ts";

test("only 5 and 10 seconds are accepted and the gateway uses its video endpoint", () => {
  assert.equal(model, "minimax-h3");
  assert.equal(baseUrl, "https://api.nyxos.shop/v1/video/generations");
  for (const value of [5, 10]) assert.equal(validSeconds(value), true);
  for (const value of [0, "5", 6, 11, null]) assert.equal(validSeconds(value), false);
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
