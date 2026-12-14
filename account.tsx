import React, { createContext, useState, useEffect, useContext } from "react";
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, db, models } from "./client";
type User = { id: string; name: string; email: string };
const defaults = {
  ru: true,
  history: true,
  guest: "",
  address: api,
  model: models[0],
};
function useStore() {
  const [prefs, set] = useState(defaults),
    [user, identify] = useState<User | null>(null),
    [ready, init] = useState(false);
  const t = (en: string, ru: string) => (prefs.ru ? ru : en);
  function update(patch: Partial<typeof defaults>) {
    set((p) => ({ ...p, ...patch }));
  }
  useEffect(() => {
    let active = true;
    async function boot() {
      const saved = await AsyncStorage.getItem("luma.preferences");
      if (saved) set({ ...defaults, ...JSON.parse(saved), address: api });
      const {
        data: { session },
      } = await db.auth.getSession();
      if (session && active) await load(session.user);
    }
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") identify(null);
    });
    const sub = AppState.addEventListener("change", (s) => {
      if (Platform.OS !== "web")
        s === "active" ? db.auth.startAutoRefresh() : db.auth.stopAutoRefresh();
    });
    boot()
      .catch(() => {})
      .finally(() => init(true));
    return () => {
      active = false;
      sub.remove();
      subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (ready)
      void AsyncStorage.setItem("luma.preferences", JSON.stringify(prefs));
  }, [ready, prefs]);
  async function load(u: {
    id: string;
    email?: string;
    user_metadata: Record<string, unknown>;
  }) {
    const { data, error } = await db
      .from("luma_profiles")
      .select("name")
      .eq("user_id", u.id)
      .maybeSingle();
    if (error) throw error;
    const name =
      data?.name ||
      String(
        u.user_metadata.luma_name || u.email?.split("@")[0] || "Luma",
      ).slice(0, 32);
    if (!data) await db.from("luma_profiles").insert({ user_id: u.id, name });
    identify({ id: u.id, email: u.email || "", name });
  }
  async function account(
    action: "register" | "login" | "profile" | "logout" | "reset" | "recover",
    values: Record<string, string> = {},
  ) {
    const { email, password, name, code } = values;
    if (action === "logout") {
      const { error } = await db.auth.signOut({ scope: "local" });
      if (error) throw error;
      identify(null);
      return;
    }
    if (action === "profile") {
      if (!name || !user) throw Error("400");
      const { error } = await db
        .from("luma_profiles")
        .upsert({ user_id: user.id, name });
      if (error) throw error;
      identify({ ...user, name });
      return;
    }
    if (!email || !email.includes("@")) throw Error("400");
    if (action === "reset") {
      const { error } = await db.auth.resetPasswordForEmail(email);
      if (error) throw Error(String(error.status));
      return;
    }
    if (password.length < 8 || (action === "register" && !name))
      throw Error("400");
    if (action === "recover") {
      const { error } = await db.auth.verifyOtp({
        email,
        token: code,
        type: "recovery",
      });
      if (error) throw Error("401");
      const result = await db.auth.updateUser({ password });
      await db.auth.signOut({ scope: "local" });
      if (result.error) throw Error("400");
      return;
    }
    const { data, error } =
      action === "register"
        ? await db.auth.signUp({
            email,
            password,
            options: { data: { luma_name: name } },
          })
        : await db.auth.signInWithPassword({ email, password });
    if (error)
      throw Error(
        error.status === 429 ? "429" : action === "login" ? "401" : "400",
      );
    if (!data.session) throw Error("confirm");
    await load(data.session.user);
  }
  return { prefs, update, user, ready, account, t, live: !!user };
}
const Context = createContext<ReturnType<typeof useStore> | null>(null);
export const useAccount = () => useContext(Context)!;
export function Account({ children }: React.PropsWithChildren) {
  const value = useStore();
  return value.ready ? (
    <Context.Provider value={value}>{children}</Context.Provider>
  ) : null;
}
