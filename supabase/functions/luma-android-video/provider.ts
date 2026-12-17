export const model = "grok-imagine-video-1.5";
export const resolution = "480p";
export const submitBody = (prompt: string) => ({ model, prompt, resolution });
export const baseUrl = "https://api.nyxos.shop/v1/video/generations";
export const videoSeconds = 8;
export const validSeconds = (seconds: unknown): seconds is 8 => seconds === videoSeconds;
export const nyxosContent = (id: string) => /^[A-Za-z0-9_-]{1,160}$/.test(id)
  ? "https://api.nyxos.shop/v1/videos/" + id + "/content" : undefined;
const object = (input: unknown): Record<string, unknown> =>
  input !== null && typeof input === "object" && !Array.isArray(input) ? input as Record<string, unknown> : {};
export function newTask(input: unknown) {
  const x = object(input), data = object(x.data), id = x.task_id ?? x.id ?? data.task_id ?? data.id;
  return typeof id === "string" && /^[A-Za-z0-9_-]{1,160}$/.test(id) ? id : undefined;
}
export function videoUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 4096) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
      /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/i.test(url.hostname) &&
      !/\.(local|internal|localhost|test|invalid)$/i.test(url.hostname) &&
      url.hostname !== "api.nyxos.shop") return url.href;
  } catch { /* malformed media URL */ }
}
export function taskResult(input: unknown, providerId?: string) {
  const x = object(input), data = object(x.data), output = object(data.output ?? x.output);
  const state = String(data.status ?? x.status ?? "").toLowerCase();
  if (["failed", "failure", "error", "cancelled", "canceled"].includes(state)) return { status: "failed" } as const;
  if (["queued", "submitted", "pending", "not_start", "initial"].includes(state)) return { status: "queued" } as const;
  if (["in_progress", "in-progress", "processing", "running", "preparing"].includes(state)) return { status: "in_progress" } as const;
  if (["completed", "succeeded", "success"].includes(state)) {
    const reported = data.result_url ?? x.result_url ?? data.url ?? x.url ?? output.url ?? data.video_url ?? x.video_url;
    const canonical = providerId && nyxosContent(providerId);
    const url = canonical && reported === canonical ? canonical : videoUrl(reported);
    if (url) return { status: "completed", url } as const;
  }
}
