import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";
const nativeStorage = {
  async getItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(key));
    if (!count) return null;
    const parts = await Promise.all(
      Array.from({ length: count }, (_, i) =>
        SecureStore.getItemAsync(key + "." + i),
      ),
    );
    return parts.some((v) => !v) ? null : parts.join("");
  },
  async setItem(key: string, value: string) {
    const parts = value.match(/[\s\S]{1,480}/gu) || [];
    await this.removeItem(key);
    await Promise.all(
      parts.map((part, i) => SecureStore.setItemAsync(key + "." + i, part)),
    );
    await SecureStore.setItemAsync(key, String(parts.length));
  },
  async removeItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(key));
    await SecureStore.deleteItemAsync(key);
    await Promise.all(
      Array.from({ length: count }, (_, i) =>
        SecureStore.deleteItemAsync(key + "." + i),
      ),
    );
  },
};
import * as SecureStore from "expo-secure-store";
import { fetch as streamFetch } from "expo/fetch";
export const api = "https://yptnpzpicvbggybzxsts.supabase.co";
const key = "sb_publishable_GDmC7ABfG8hpwo-Ixl3AaA_R0cg1OF_";
export const db = createClient(api, key, {
  auth: {
    storage: Platform.OS === "web" ? undefined : nativeStorage,
    storageKey: "luma-supabase-v1",
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
export const models = ["claude-haiku-4-5-20251001", "deepseek-v4.1-flash"];
export async function post(
  path: "/chat" | "/images",
  body: object,
  signal: AbortSignal,
  progress?: (s: string) => void,
) {
  const {
    data: { session },
  } = await db.auth.getSession();
  if (!session) throw Error("Sign in again or check model access.");
  const res = await streamFetch(api + "/functions/v1/luma" + path, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok)
    throw Error(
      res.status === 503
        ? "Nyxos is not configured."
        : res.status === 429
          ? "Too many requests. Please try again later."
          : res.status === 402
            ? "Check your Nyxos balance."
            : "Request failed. Check the connection and model settings.",
    );
  if (!res.headers.get("content-type")?.includes("text/event-stream"))
    return res.json();
  const reader = res.body!.getReader(),
    decoder = new TextDecoder();
  let buffer = "",
    text = "";
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") return { text };
      const part = JSON.parse(payload).choices?.[0]?.delta?.content;
      if (part) {
        text += part;
        progress?.(text);
      }
    }
  }
  return { text };
}
