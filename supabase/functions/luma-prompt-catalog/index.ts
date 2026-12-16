import { createClient } from "npm:@supabase/supabase-js@2.95.3";
import { createCatalogHandler, type PromptCard } from "./catalog.ts";

const DATA = "luma_prompt_catalog";
const BUCKET = "luma-prompt-covers";
const PAGE_SIZE = 12;
const columns = "id,rank,title,prompt,object_path,created_at";
const backend = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const table = () => backend.from(DATA);
const covers = () => backend.storage.from(BUCKET);
type Row = { id: string; rank: number; title: string; prompt: string; object_path: string; created_at: string };
function card(row: Row, imageUrl: string): PromptCard {
  return { id: row.id, title: row.title, prompt: row.prompt, imageUrl, createdAt: row.created_at };
}
async function sign(row: Row) {
  const { data } = await covers().createSignedUrl(row.object_path, 900);
  return card(row, data?.signedUrl ?? "");
}
async function existing(creator: string, key: string) {
  const { data, error } = await table().select(columns).eq("created_by", creator).eq("content_key", key).maybeSingle();
  if (error) throw Error("catalog read");
  return data as Row | null;
}

Deno.serve(createCatalogHandler({
  async authorize(token) {
    const { data, error } = await backend.auth.getUser(token);
    if (error && (error.status === 0 || (error.status ?? 0) >= 500)) throw Error("auth temporarily unavailable");
    const user = data.user;
    if (error || !user?.email_confirmed_at || user.is_anonymous) return 401;
    const { data: m, error: roleError } = await backend.from("luma_ios_members")
      .select("is_admin").eq("user_id", user.id).maybeSingle();
    if (roleError) throw Error("catalog membership");
    if (!m) return 403;
    return { id: user.id, isAdmin: m.is_admin === true };
  },
  async list(cursor) {
    let query = table().select(columns).order("rank", { ascending: false }).limit(PAGE_SIZE + 1);
    if (cursor !== undefined) query = query.lt("rank", cursor);
    const { data, error } = await query;
    if (error || !data) throw Error("catalog list");
    const rows = data.slice(0, PAGE_SIZE) as Row[];
    const signed = rows.length ? await covers().createSignedUrls(rows.map((r) => r.object_path), 900) : { data: [] };
    const links = new Map((signed.data ?? []).map((r) => [r.path, r.signedUrl]));
    return {
      cards: rows.map((r) => card(r, links.get(r.object_path) ?? "")),
      ...(data.length > PAGE_SIZE ? { nextCursor: String(rows[rows.length - 1].rank) } : {}),
    };
  },
  async create(member, draft) {
    const description = new TextEncoder().encode(JSON.stringify([draft.title, draft.prompt]));
    const bytes = new Uint8Array(description.length + draft.image.length);
    bytes.set(description); bytes.set(draft.image, description.length);
    const contentKey = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (byte) => byte.toString(16).padStart(2, "0")).join("");
    const previous = await existing(member.id, contentKey);
    if (previous) return sign(previous);

    const id = crypto.randomUUID();
    const path = id + ".jpg";
    const upload = await covers().upload(path, draft.image, { contentType: "image/jpeg", cacheControl: "300", upsert: false });
    if (upload.error) throw Error("catalog upload");
    const { data, error } = await table().insert({
      id, title: draft.title, prompt: draft.prompt, object_path: path, created_by: member.id, content_key: contentKey,
    }).select(columns).single();
    if (!error && data) return sign(data as Row);
    // Do not delete the cover on an ambiguous transport failure: PostgREST may
    // have accepted that insert. Retry resolves the card via its content key.
    if (error?.code === "23505") {
      const saved = await existing(member.id, contentKey);
      if (saved?.id !== id) await covers().remove([path]).catch(() => undefined);
      if (saved) return sign(saved);
    } else if (error?.code && /^23/.test(error.code)) {
      await covers().remove([path]).catch(() => undefined);
    }
    throw Error("catalog insert");
  },
}));
