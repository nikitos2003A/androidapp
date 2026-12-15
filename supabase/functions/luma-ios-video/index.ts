import { createClient } from "npm:@supabase/supabase-js@2.95.3";
import { cors, reply, read } from "../_shared/images.ts";
import { video } from "../_shared/video.ts";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply(405);
  const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply(401);
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const {
    data: { user },
    error: authError,
  } = await admin.auth.getUser(token);
  if (authError || !user || !user.email_confirmed_at || user.is_anonymous)
    return reply(401);
  const { data: member, error } = await admin
    .from("luma_ios_members")
    .select("video_balance")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) return reply(500);
  if (!member) return reply(403);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return reply(415);
  const input = await read(req).catch(() => null);
  if (!input) return reply(413);

  if (input.seconds !== undefined && ![3, 6, 10].includes(input.seconds))
    return reply(400);
  const reserve = async () => {
    const { data, error } = await admin.rpc("luma_ios_video_debit", {
      uid: user.id,
    });
    if (error) return reply(500);
    if (!data) return reply(429, { reason: "balance" });
  };
  if (input.action === "photo") {
    if (![3, 6, 10].includes(input.seconds)) return reply(400);
    return (await reserve()) ?? reply(200, { ok: true });
  }
  if (!member.video_balance) return reply(429, { reason: "balance" });
  const deadline = new Date(Date.now() + 100000).toISOString();
  let locked = false;
  const response = await video(input, async () => {
    const lease = await admin
      .from("luma_ios_members")
      .update({ video_until: deadline })
      .eq("user_id", user.id)
      .gt("video_balance", 0)
      .lt("video_until", new Date().toISOString())
      .select("user_id")
      .maybeSingle();
    if (lease.error) return reply(500);
    if (!lease.data) return reply(409, { reason: "busy" });
    locked = true;
  });
  if (!locked) return response;
  const done = await admin.rpc("luma_ios_video_finish", {
    uid: user.id,
    deadline,
    succeeded: response.ok,
  });
  if (done.error) return reply(500);
  if (response.ok && !done.data) return reply(429, { reason: "balance" });
  return response;
});
