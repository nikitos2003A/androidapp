import React, { createContext, useContext, useState, useEffect } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { api, connect, setToken, accountRequest } from "./client";
type User = { id: string; name: string; email: string };
const sessionKey = "luma.session";
const vault =
  Platform.OS === "web"
    ? {
        get: () => Promise.resolve(sessionStorage.getItem(sessionKey)),
        put: (s: string) =>
          s
            ? sessionStorage.setItem(sessionKey, s)
            : sessionStorage.removeItem(sessionKey),
      }
    : {
        get: () => SecureStore.getItemAsync(sessionKey),
        put: (s: string) =>
          s
            ? SecureStore.setItemAsync(sessionKey, s)
            : SecureStore.deleteItemAsync(sessionKey),
      };
const defaults = { ru: true, history: true, guest: "", address: api || "" };
function useStore() {
  const [prefs, set] = useState(defaults),
    [user, identify] = useState<User | null>(null),
    [ready, init] = useState(false);
  const t = (en: string, ru: string) => (prefs.ru ? ru : en);
  function update(patch: Partial<typeof defaults>) {
    set((p) => ({ ...p, ...patch }));
  }
  useEffect(() => {
    async function boot() {
      const saved = await AsyncStorage.getItem("luma.preferences");
      const settings = saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
      set(settings);
      connect(settings.address);
      const raw = await vault.get();
      if (!raw || !settings.address) return;
      const { address, session } = JSON.parse(raw);
      if (address !== settings.address) return;
      setToken(session);
      try {
        const data = await accountRequest("profile", {});
        identify(data.user);
      } catch {
        setToken("");
      }
    }
    boot()
      .catch(() => {})
      .finally(() => init(true));
  }, []);
  useEffect(() => {
    if (ready)
      void AsyncStorage.setItem("luma.preferences", JSON.stringify(prefs));
  }, [ready, prefs]);
  async function account(
    action: "register" | "login" | "profile" | "logout",
    values: Record<string, string> = {},
  ) {
    if (action === "logout") {
      try {
        await accountRequest(action, {});
      } finally {
        setToken("");
        identify(null);
        await vault.put("");
      }
      return;
    }
    const data = await accountRequest(action, values);
    if (data.session) {
      await vault.put(
        JSON.stringify({ address: prefs.address, session: data.session }),
      );
      setToken(data.session);
    }
    identify(data.user);
  }
  async function address(s: string) {
    if (user) throw Error("logout");
    const url = s.trim().replace(/\/+$/, "");
    if (
      url &&
      !/^https:\/\/[^\s/?#@]+(\/[^\s?#]*)?$|^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/.test(
        url,
      )
    )
      throw Error("url");
    await vault.put("");
    connect(url);
    update({ address: url });
  }
  return {
    prefs,
    update,
    user,
    account,
    ready,
    t,
    address,
    live: !!user && !!prefs.address,
  };
}
const Context = createContext<ReturnType<typeof useStore> | null>(null);
export const useAccount = () => useContext(Context)!;
export function Account({ children }: React.PropsWithChildren) {
  const value = useStore();
  return value.ready ? (
    <Context.Provider value={value}>{children}</Context.Provider>
  ) : null;
}
