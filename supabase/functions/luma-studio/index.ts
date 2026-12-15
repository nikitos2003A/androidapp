import { createClient } from "npm:@supabase/supabase-js@2.95.3";
import { cors, reply, read, render } from "../_shared/images.ts";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply(405);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return reply(415);
  const input = await read(req).catch(() => null);
  if (!input) return reply(413);
  return render(input, async () => {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );
    const { data, error } = await admin.rpc("luma_reserve", {
      uid: "00000000-0000-0000-0000-000000000000",
      category: "image",
    });
    if (error) return reply(500);
    if (!data) return reply(429, { reason: "quota" });
  });
});
