export type PromptCard = { id: string; title: string; prompt: string; imageUrl: string; createdAt: string };
export type PromptPage = { cards: PromptCard[]; nextCursor?: string };
export type PromptDraft = { title: string; prompt: string; image: Uint8Array<ArrayBuffer> };
type Member = { id: string; isAdmin: boolean };
type Dependencies = {
  authorize: (token: string) => Promise<Member | 401 | 403>;
  list: (cursor?: number) => Promise<PromptPage>;
  create: (member: Member, draft: PromptDraft) => Promise<PromptCard>;
};

const bytesLimit = 2_020_000;
const prefixLimit = 2_000_000;
function json(status: number, body: unknown) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function readBody(req: Request) {
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return 415;
  if (Number(req.headers.get("content-length")) > bytesLimit) return 413;
  if (!req.body) return 400;
  const reader = req.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let n = 0, text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.byteLength;
      if (n > bytesLimit) { void reader.cancel().catch(() => undefined); return 413; }
      text += decoder.decode(value, { stream: true });
    }
    const value: unknown = JSON.parse(text + decoder.decode());
    if (!value || Array.isArray(value) || typeof value !== "object") return 400;
    return value as Record<string, unknown>;
  } catch { return 400; }
  finally { reader.releaseLock(); }
}

// Accept a real JPEG frame up to 1280 pixels on either side; the mobile encoder
// strips original photo metadata before upload. No external URL is accepted.
export function decodeCover(value: unknown): Uint8Array<ArrayBuffer> | undefined {
  if (typeof value !== "string" || value.length > prefixLimit || !value.startsWith("/9j/") ||
      value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return;
  let bytes: Uint8Array<ArrayBuffer>;
  try { bytes = Uint8Array.from(atob(value), (char) => char.charCodeAt(0)); }
  catch { return; }
  const end = bytes.length - 2;
  if (end < 14 || bytes[end] !== 255 || bytes[end + 1] !== 217) return;
  let i = 2, validFrame = false;
  while (i + 3 < end) {
    if (bytes[i++] !== 0xff) return;
    while (i < end && bytes[i] === 0xff) i++;
    const marker = bytes[i++];
    const len = (bytes[i] << 8) | bytes[i + 1];
    if (len < 2 || i + len > end) return;
    if (marker === 0xda) return validFrame && i + len < end ? bytes : undefined;
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (validFrame || len < 11 || bytes[i + 2] !== 8) return;
      const h = (bytes[i + 3] << 8) | bytes[i + 4];
      const w = (bytes[i + 5] << 8) | bytes[i + 6];
      if (w < 1 || h < 1 || w > 1280 || h > 1280) return;
      validFrame = true;
    }
    i += len;
  }
}

export function createCatalogHandler(deps: Dependencies) {
  return async (req: Request) => {
    if (req.method !== "POST") return json(405, { code: "method" });
    const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token || token.length > 8192) return json(401, { code: "session" });
    try {
      const member = await deps.authorize(token);
      if (member === 401) return json(401, { code: "session" });
      if (member === 403) return json(403, { code: "membership" });
      const value = await readBody(req);
      if (typeof value === "number") return json(value, { code: "body" });
      if (value.action === "list") {
        const c = value.cursor;
        if (c !== undefined && (typeof c !== "string" || !/^\d{1,15}$/.test(c) || Number(c) <= 0))
          return json(400, { code: "cursor" });
        return json(200, await deps.list(c === undefined ? undefined : Number(c)));
      }
      if (value.action !== "create") return json(400, { code: "action" });
      if (!member.isAdmin) return json(403, { code: "admin" });
      const title = typeof value.title === "string" ? value.title.trim() : "";
      const prompt = typeof value.prompt === "string" ? value.prompt.trim() : "";
      if (!title || title.length > 80 || !prompt || prompt.length > 2000)
        return json(400, { code: "text" });
      const image = decodeCover(value.jpegBase64);
      if (!image) return json(422, { code: "photo" });
      const card = await deps.create(member, { title, prompt, image });
      return json(201, { card });
    } catch { return json(503, { code: "unavailable" }); }
  };
}
