import { iosEndpoint } from "./client";

export const VIDEO_SECONDS = 8;
const videoEndpoint = iosEndpoint.replace(/luma-ios$/, "luma-android-video");
export type VideoSeconds = 5 | 8 | 10;
export type VideoJob = { id: string; seconds: VideoSeconds; status: "queued" | "in_progress" | "completed" | "failed"; url?: string; protected?: boolean };
type VideoRequest = { action: "status" } | { action: "start"; seconds: typeof VIDEO_SECONDS; prompt: string };

export async function callVideo(token: () => Promise<string>, body: VideoRequest, signal: AbortSignal): Promise<VideoJob | undefined> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) abort();
  signal.addEventListener("abort", abort);
  const timer = setTimeout(abort, 22000);
  try {
    const auth = await token();
    const res = await fetch(videoEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + auth },
      signal: controller.signal, body: JSON.stringify(body),
    }).catch(() => { throw Error("Нет связи с сервисом видео. Проверьте интернет и повторите."); });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 401) throw Error("Войдите в Luma заново.");
      if (data?.code === "busy") throw Error("Другая генерация уже запущена. Попробуйте позже.");
      if (data?.code === "balance") throw Error("Нет кредитов на видео. Обратитесь к администратору.");
      if (data?.code === "disabled" || res.status === 404) throw Error("Сервис создания видео пока не подключён.");
      if (data?.code === "upgrade") throw Error("Обновите Luma, чтобы создать видео.");
      if (data?.code === "provider_balance") throw Error("На балансе Nyxos недостаточно средств для видео.");
      if (data?.code === "provider_rejected") throw Error("Nyxos отклонил запрос на видео. Кредит Luma возвращён.");
      if (data?.code === "provider_access") throw Error("Nyxos не разрешил запрос к сервису видео.");
      if (res.status === 403) throw Error("Аккаунту недоступно создание видео.");
      throw Error("Сервис видео временно недоступен. Проверьте статус позже.");
    }
    if (data?.job === null) return;
    const job = data?.job;
    if (!job || !/^[0-9a-f-]{36}$/.test(job.id) || ![5, 8, 10].includes(job.seconds) ||
      !["queued", "in_progress", "completed", "failed"].includes(job.status) ||
      (job.status === "completed" && job.protected !== true && (typeof job.url !== "string" || !job.url.startsWith("https://"))))
      throw Error("Сервис видео вернул неверный ответ.");
    if (job.status === "completed" && job.protected === true)
      return { id: job.id, seconds: job.seconds, status: job.status, protected: true, url: videoEndpoint + "?content=" + job.id };
    return { id: job.id, seconds: job.seconds, status: job.status, ...(job.status === "completed" ? { url: job.url } : {}) };
  } finally { clearTimeout(timer); signal.removeEventListener("abort", abort); }
}
