import { createClient } from "npm:@supabase/supabase-js@2.95.3";
import { cors, reply, read, render } from "../_shared/images.ts";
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
    .select("balance,is_admin,video_balance")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) return reply(500);
  if (!member) return reply(403);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return reply(415);
  const input = await read(req).catch(() => null);
  if (!input) return reply(413);
  const { action } = input;
  if (action === "me")
    return reply(200, { ...member, user_id: user.id, email: user.email });
  if (action === "generate") {
    let ticket: string | undefined;
    const response = await render(input, async () => {
      const { data, error } = await admin.rpc("luma_ios_debit", {
        uid: user.id,
      });
      if (error) return reply(500);
      if (!data) return reply(429, { reason: "balance" });
      ticket = data;
    });
    if (ticket && !response.ok) {
      const result = await admin.rpc("luma_ios_refund", { ticket });
      if (result.error) {
        const retry = await admin.rpc("luma_ios_refund", { ticket });
        if (retry.error) return reply(500, { reason: "refund" });
      }
    }
    return response;
  }
  if (["redeem", "codes", "disable", "issue"].includes(action)) {
    if (action !== "redeem" && !member.is_admin) return reply(403);
    const fields: Record<string, unknown> = {
      actor: user.id,
      operation: action,
    };
    if (action === "issue") {
      if (
        [input.photos, input.videos].some(
          (v) => !Number.isInteger(v) || v < 0 || v > 10000,
        ) ||
        input.photos + input.videos < 1
      )
        return reply(400);
      fields.photo_count = input.photos;
      fields.video_count = input.videos;
    }
    if (action === "redeem" || action === "disable") {
      if (
        typeof input.code !== "string" ||
        !/^[0-9a-f]{16}$/i.test(input.code.trim())
      )
        return reply(400, { reason: "invalid_code" });
      fields.entered = input.code.trim().toUpperCase();
    }
    const result = await admin.rpc("luma_ios_promo", fields);
    if (result.error)
      return result.error.message === "invalid_code"
        ? reply(409, { reason: "invalid_code" })
        : reply(500);
    return reply(200, result.data);
  }
  if (!member.is_admin) return reply(403);
  if (!["create", "enroll", "list", "set"].includes(action)) return reply(400);
  const args: Record<string, unknown> = {
    actor: user.id,
    operation: action === "create" ? "enroll" : action,
  };
  if (action === "enroll" || action === "create") {
    if (
      typeof input.email !== "string" ||
      input.email.length > 254 ||
      !/^\S+@\S+\.\S+$/.test(input.email.trim())
    )
      return reply(400);
    const email = input.email.trim().toLowerCase();
    args.address = email;
    if (action === "create") {
      if (
        typeof input.password !== "string" ||
        input.password.length < 10 ||
        input.password.length > 72
      )
        return reply(400);
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: input.password,
        email_confirm: true,
      });
      if (error || !data.user) return reply(409, { reason: "create" });
      args.target = data.user.id;
    }
  }
  if (action === "set") {
    if (
      !Number.isInteger(input.amount) ||
      input.amount < 0 ||
      input.amount > 1000000 ||
      !Number.isSafeInteger(input.expected) ||
      typeof input.target !== "string"
    )
      return reply(400);
    if (input.videos !== undefined) {
      if (
        !Number.isInteger(input.videos) ||
        input.videos < 0 ||
        input.videos > 1000000
      )
        return reply(400);
      args.videos = input.videos;
    }
    Object.assign(args, {
      amount: input.amount,
      expected: input.expected,
      target: input.target,
    });
  }
  const result = await admin.rpc("luma_ios_manage_v2", args);
  if (result.error)
    return reply(409, {
      reason: result.error.message === "stale" ? "stale" : "enroll",
    });
  return reply(200, { users: result.data });
});
