import { iosEndpoint } from "./client";

export type PromptCard = { id: string; title: string; prompt: string; imageUrl: string; createdAt: string };
export type PromptPage = { cards: PromptCard[]; nextCursor?: string };
type GetToken = () => Promise<string>;
type Draft = { title: string; prompt: string; jpegBase64: string };
const endpoint = iosEndpoint.replace(/luma-ios$/, "luma-prompt-catalog");

function message(status: number, code: unknown) {
  if (status === 401) return "Сессия истекла. Войдите в Luma заново.";
  if (status === 403) return code === "admin" ? "Публиковать промпты может только администратор." : "Аккаунт не подключён к каталогу Luma.";
  if (status === 413 || status === 422) return "Фото не удалось обработать. Выберите другое изображение.";
  if (code === "text") return "Введите название до 80 и промпт до 2000 символов.";
  return "Каталог пока недоступен. Попробуйте ещё раз.";
}
async function call(getToken: GetToken, body: object, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort);
  const timeout = setTimeout(abort, 22_000);
  try {
    const token = await getToken();
    if (controller.signal.aborted) throw Error("Запрос занял слишком много времени.");
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(body), signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || typeof payload !== "object" || Array.isArray(payload))
      throw Error(message(response.status, payload?.code));
    return payload;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
function isCard(value: unknown): value is PromptCard {
  if (!value || typeof value !== "object") return false;
  const c = value as Record<string, unknown>;
  return ["id", "title", "prompt", "imageUrl", "createdAt"].every((key) => typeof c[key] === "string") &&
    (c.imageUrl === "" || (c.imageUrl as string).startsWith("https://"));
}
export async function listPromptCards(getToken: GetToken, cursor?: string, signal?: AbortSignal): Promise<PromptPage> {
  const data = await call(getToken, { action: "list", cursor }, signal);
  if (!Array.isArray(data.cards) || !data.cards.every(isCard) ||
      (data.nextCursor !== undefined && typeof data.nextCursor !== "string"))
    throw Error("Получен неверный ответ каталога.");
  return { cards: data.cards, nextCursor: data.nextCursor };
}
export async function createPromptCard(getToken: GetToken, draft: Draft, signal?: AbortSignal): Promise<PromptCard> {
  const data = await call(getToken, { action: "create", ...draft }, signal);
  if (!isCard(data.card)) throw Error("Не удалось подтвердить публикацию. Безопасно повторите с теми же данными.");
  return data.card;
}
