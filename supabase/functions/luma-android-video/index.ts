import { createClient } from "npm:@supabase/supabase-js@2.95.3";
import { baseUrl, newTask, nyxosContent, submitBody, taskResult, validSeconds, videoSeconds } from "./provider.ts";

type Job = { id: string; seconds: 5 | 8 | 10; status: string; provider_id: string | null; url: string | null; created_at: string };
const cols = "id,seconds,status,provider_id,url,created_at";
const headers = { "Cache-Control": "no-store" };
const reply = (status: number, data: object) => Response.json(data, { status, headers });
const visible = (job: Job) => ({
  id: job.id, seconds: job.seconds,
  status: job.status === "starting" ? "queued" : job.status,
  ...(job.status === "completed" ? (
    job.provider_id && job.url === nyxosContent(job.provider_id) ? { protected: true } : { url: job.url }
  ) : {}),
});
const respondJob = (job: Job) => reply(200, { job: visible(job) });

async function readInput(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json") || !req.body) return;
  const reader = req.body.getReader(), decoder = new TextDecoder();
  let length = 0, text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 16000) { await reader.cancel(); return; }
    text += decoder.decode(value, { stream: true });
  }
  const input = JSON.parse(text + decoder.decode());
  return input && typeof input === "object" && !Array.isArray(input) ? input : undefined;
}

Deno.serve(async (req) => {
  if (!["POST", "GET"].includes(req.method)) return reply(405, {});
  const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply(401, {});
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await admin.auth.getUser(token);
  if (authError || !user || user.is_anonymous || !user.email_confirmed_at) return reply(401, {});
  const membership = await admin.from("luma_ios_members").select("user_id").eq("user_id", user.id).maybeSingle();
  if (membership.error) return reply(500, {});
  if (!membership.data) return reply(403, {});
  const key = Deno.env.get("LUMA_ANDROID_VIDEO_NYXOS_KEY")?.trim();
  if (!key) return reply(503, { code: "disabled" });

  if (req.method === "GET") {
    const id = new URL(req.url).searchParams.get("content");
    if (!id || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) return reply(400, {});
    const found = await admin.from("luma_android_video_jobs").select(cols)
      .eq("user_id", user.id).eq("id", id).eq("status", "completed").maybeSingle<Job>();
    if (found.error) return reply(500, {});
    const job = found.data;
    const source = job?.provider_id && nyxosContent(job.provider_id);
    if (!source || job?.url !== source) return reply(404, {});
    const range = req.headers.get("range");
    if (range && !/^bytes=(?:[0-9]{1,12}-[0-9]{0,12}|-[0-9]{1,12})$/.test(range)) return reply(416, {});
    const upstream = await fetch(source, {
      method: "GET", headers: { Authorization: "Bearer " + key, ...(range ? { Range: range } : {}) },
      redirect: "error", signal: AbortSignal.timeout(90000),
    }).catch(() => null);
    if (upstream?.status === 416) {
      const length = upstream.headers.get("content-range");
      if (upstream.body) void upstream.body.cancel().catch(() => undefined);
      return new Response(null, { status: 416, headers: { ...headers, ...(length ? { "Content-Range": length } : {}) } });
    }
    const mime = upstream?.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (!upstream?.body || ![200, 206].includes(upstream.status) || !["video/mp4", "application/octet-stream"].includes(mime ?? "")) {
      if (upstream?.body) void upstream.body.cancel().catch(() => undefined);
      return reply(502, { code: "provider" });
    }
    const media = new Headers({ ...headers, "Content-Type": "video/mp4", "X-Content-Type-Options": "nosniff" });
    for (const name of ["content-range", "accept-ranges"]) {
      const value = upstream.headers.get(name);
      if (value) media.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers: media });
  }

  const input = await readInput(req).catch(() => undefined);
  if (!input || !["start", "status"].includes(input.action)) return reply(400, {});

  const finish = async (id: string, result: ReturnType<typeof taskResult>, refund = false) => {
    if (!result) return false;
    const updated = await admin.rpc("luma_android_video_finish", {
      owner_id: user.id, job_id: id, final_status: result.status,
      result_url: "url" in result ? result.url : null, refund,
    });
    return !updated.error && updated.data === true;
  };

  if (input.action === "start") {
    const prompt = typeof input.prompt === "string" ? input.prompt.trim() : "";
    if (!validSeconds(input.seconds)) return reply(409, { code: "upgrade" });
    if (!prompt || prompt.length > 2000) return reply(400, {});
    const reserved = await admin.rpc("luma_android_video_start", { owner_id: user.id, clip_seconds: videoSeconds });
    if (reserved.error) return reply(500, {});
    if (reserved.data?.code === "busy") return reply(409, { code: "busy" });
    if (reserved.data?.code === "balance") return reply(429, { code: "balance" });
    if (reserved.data?.existing) return respondJob(reserved.data.job as Job);
    const job = reserved.data?.job as Job | undefined;
    if (!job) return reply(500, {});
    const upstream = await fetch(baseUrl, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(14000),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(submitBody(prompt)),
    }).catch(() => null);
    if (!upstream || upstream.status >= 500) return respondJob(job);
    if (!upstream.ok) {
      if (!(await finish(job.id, { status: "failed" }, true))) return reply(500, {});
      return reply(502, { code: [401, 403].includes(upstream.status) ? "provider_access" : upstream.status === 402 ? "provider_balance" : "provider_rejected" });
    }
    const id = newTask(await upstream.json().catch(() => null));
    if (!id) return respondJob(job); // Acceptance uncertain; do not re-submit.
    const queued = await admin.from("luma_android_video_jobs")
      .update({ provider_id: id, status: "queued" }).eq("user_id", user.id).eq("id", job.id).eq("status", "starting")
      .select(cols).single<Job>();
    return queued.data ? respondJob(queued.data) : respondJob(job);
  }

  const latest = await admin.from("luma_android_video_jobs").select(cols).eq("user_id", user.id)
    .order("created_at", { ascending: false }).limit(1).maybeSingle<Job>();
  if (latest.error) return reply(500, {});
  const job = latest.data;
  if (!job) return reply(200, { job: null });
  if (["completed", "failed"].includes(job.status)) return respondJob(job);
  const elapsed = Date.now() - Date.parse(job.created_at);
  if (elapsed > (job.provider_id ? 86400000 : 120000)) {
    if (!(await finish(job.id, { status: "failed" }))) return reply(409, {});
    return respondJob({ ...job, status: "failed" });
  }
  if (!job.provider_id) return respondJob(job); // Uncertain submit; it is never blindly retried.
  if (!newTask({ task_id: job.provider_id })) return reply(500, {});
  // The lease limits upstream reads even with multiple devices open on the same account.
  const now = new Date();
  const lease = await admin.from("luma_android_video_jobs")
    .update({ next_poll_at: new Date(now.getTime() + 22000).toISOString() })
    .eq("user_id", user.id).eq("id", job.id).lt("next_poll_at", now.toISOString())
    .in("status", ["queued", "in_progress"]).select("id").maybeSingle();
  if (lease.error) return reply(500, {});
  if (!lease.data) return respondJob(job);
  const upstream = await fetch(baseUrl + "/" + encodeURIComponent(job.provider_id), {
    method: "GET", headers: { Authorization: "Bearer " + key },
    redirect: "error", signal: AbortSignal.timeout(12000),
  }).catch(() => null);
  if (!upstream?.ok) return reply(502, { code: upstream && [401, 403].includes(upstream.status) ? "provider_access" : "provider" });
  const after = taskResult(await upstream.json().catch(() => null), job.provider_id);
  if (!after) return reply(502, { code: "provider" });
  if (after.status === "queued" || after.status === "in_progress")
    return respondJob({ ...job, status: after.status });
  if (!(await finish(job.id, after, after.status === "failed"))) return reply(500, {});
  return respondJob({ ...job, status: after.status, url: "url" in after ? after.url : null });
});
