export let api = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
let token = "";
export function setToken(s: string) {
  token = s;
}
export function connect(url: string) {
  api = url;
  token = "";
}
async function request(path: string, body: unknown, signal: AbortSignal) {
  if (!api) throw Error("offline");
  const res = await fetch(api + path, {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw Error(String(res.status));
  return res.json();
}
export async function accountRequest(path: string, body: unknown) {
  const task = new AbortController();
  const timer = setTimeout(() => task.abort(), 12000);
  try {
    return await request("/" + path, body, task.signal);
  } finally {
    clearTimeout(timer);
  }
}
export async function post(
  path: "/chat" | "/images",
  body: unknown,
  signal: AbortSignal,
) {
  try {
    return await request(path, body, signal);
  } catch (e) {
    const code = e instanceof Error ? e.message : "";
    throw Error(
      code === "401"
        ? "Sign in again or check model access."
        : code === "503"
          ? "Nyxos is not configured."
          : code === "429"
            ? "Too many requests. Please try again later."
            : code === "402"
              ? "Check your Nyxos balance."
              : "Request failed. Check the connection and model settings.",
    );
  }
}
