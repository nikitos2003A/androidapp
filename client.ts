export const ratios = ["1:1", "2:3", "3:2", "9:16", "16:9"] as const;
export type Ratio = (typeof ratios)[number];
export type Mode = "text" | "reference";
const endpoint =
  "https://yptnpzpicvbggybzxsts.supabase.co/functions/v1/luma-studio";
export const iosEndpoint =
  "https://yptnpzpicvbggybzxsts.supabase.co/functions/v1/luma-ios";
export function imageData(data?: string | null) {
  if (!data) throw Error("Не удалось открыть файл.");
  if (data.length > 6990508) throw Error("Выберите изображение до 5 МБ.");
  const ext = data.startsWith("/9j/")
    ? "jpeg"
    : data.startsWith("iVBORw0KGgo")
      ? "png"
      : data.startsWith("UklGR")
        ? "webp"
        : "";
  if (!ext) throw Error("Подойдут JPG, PNG или WebP.");
  return { data, uri: "data:image/" + ext + ";base64," + data };
}
export async function generate(
  mode: Mode,
  prompt: string,
  reference: string | undefined,
  signal: AbortSignal,
  example?: string,
  token?: string,
  ratio: Ratio = "1:1",
) {
  let res;
  try {
    res = await fetch(token ? iosEndpoint : endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify({
        ...(token ? { action: "generate", ratio } : {}),
        mode,
        prompt,
        reference: mode === "reference" ? reference : undefined,
        example: mode === "reference" ? example : undefined,
      }),
      signal,
    });
  } catch {
    throw Error("Не удалось подключиться. Проверьте интернет.");
  }
  const result = await res.json().catch(() => ({}));
  if (result.reason === "balance")
    throw Error("Генерации закончились. Обратитесь к администратору.");
  if (result.reason === "refund")
    throw Error("Не удалось вернуть квоту. Свяжитесь с администратором.");
  if (result.reason === "quota")
    throw Error(
      "Общий лимит на сегодня исчерпан. Новые попытки появятся в 00:00 UTC.",
    );
  if ([413, 415].includes(res.status))
    throw Error("Выберите JPG, PNG или WebP до 5 МБ.");
  if (res.status === 504)
    throw Error("Генерация заняла слишком много времени.");
  if (!res.ok || !result.uri)
    throw Error(
      "Не удалось создать изображение. Попробуйте позже или измените описание.",
    );
  return result.uri as string;
}
export function cropArea(w: number, h: number, ratio: Ratio) {
  const [x, y] = ratio.split(":").map(Number);
  const unit = Math.floor(Math.min(w / x, h / y));
  if (unit < 1) throw Error("Изображение слишком маленькое.");
  const width = unit * x,
    height = unit * y;
  return {
    originX: Math.floor((w - width) / 2),
    originY: Math.floor((h - height) / 2),
    width,
    height,
  };
}
