export const api = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
export async function post(
  path: "/chat" | "/images",
  body: unknown,
  signal: AbortSignal,
) {
  if (!api) throw Error("Connect the server to use Nyxos.");
  const res = await fetch(api + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    if ([401, 403].includes(res.status))
      throw Error("Check the server key, model access and allowed origin.");
    if (res.status === 429)
      throw Error("Too many requests. Please try again later.");
    if (res.status === 402) throw Error("Check your Nyxos balance.");
    throw Error("Request failed. Check the connection and model settings.");
  }
  return res.json();
}
