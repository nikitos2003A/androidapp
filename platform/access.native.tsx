import { useState, useEffect, useRef } from "react";
import {
  AppState,
  View,
  Text,
  Image,
  TextInput,
  ScrollView,
  Keyboard,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { createClient } from "@supabase/supabase-js";
import {
  LogOut,
  Users,
  RefreshCw,
  Check,
  Eye,
  EyeOff,
} from "lucide-react-native";
import type { GateProps } from "./accessTypes";
import { keyboardBehavior } from "./device";
import { NavigationModal } from "./NavigationSurface";
import PromptCatalogAdmin from "./PromptCatalogAdmin.native";
import { iosEndpoint } from "../client";
import { LumaAccessError, profileError, signInLuma } from "../lumaAuth";

const supa = createClient(
  "https://yptnpzpicvbggybzxsts.supabase.co",
  "sb_publishable_GDmC7ABfG8hpwo-Ixl3AaA_R0cg1OF_",
  {
    auth: {
      persistSession: false,
      detectSessionInUrl: false,
      autoRefreshToken: false,
    },
  },
);
const mint = "#89f3ce",
  ink = "#091318",
  slate = "#19292f";
type Profile = { email: string; balance: number; is_admin: boolean };
type Row = Profile & { user_id: string; revision: number };
async function token() {
  const { data, error } = await supa.auth.getSession();
  if (error || !data.session?.access_token) throw new LumaAccessError("session", "Войдите заново.");
  return data.session.access_token;
}
async function call<T>(
  action: string,
  fields: Record<string, unknown> = {},
  freshToken?: string,
): Promise<T> {
  const bearer = freshToken ?? await token();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    let res: Response;
    try {
      res = await fetch(iosEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + bearer,
        },
        body: JSON.stringify({ action, ...fields }),
        signal: controller.signal,
      });
    } catch {
      throw new LumaAccessError("unavailable", action === "me"
        ? "Вход принят, но сервер Luma не ответил при проверке доступа."
        : "Сервер Luma не ответил. Проверьте подключение и повторите попытку.");
    }
    const body = await res.json().catch(() => undefined);
    if (!res.ok) throw profileError(action, res.status, body?.reason);
    if (!body || (action === "me" &&
        (typeof body.email !== "string" || typeof body.balance !== "number" || typeof body.is_admin !== "boolean")))
      throw profileError(action, 502);
    return body as T;
  } finally { clearTimeout(timeout); }
}
function Button({
  label,
  disabled,
  onPress,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[s.button, disabled && { opacity: 0.45 }]}
    >
      <Text style={{ color: ink, fontWeight: "700", fontSize: 16 }}>
        {label}
      </Text>
    </Pressable>
  );
}
function Credentials({
  email,
  setEmail,
  password,
  setPassword,
  creating = false,
  existing = false,
  busy,
}: {
  email: string;
  setEmail: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  creating?: boolean;
  existing?: boolean;
  busy: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <>
      <TextInput
        style={s.field}
        editable={!busy}
        value={email}
        onChangeText={setEmail}
        placeholder="Email"
        accessibilityLabel="Email"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        placeholderTextColor="#a1b5b8"
        textContentType={creating ? "none" : "username"}
      />
      {!existing && (
        <View style={[s.row, { backgroundColor: slate, borderRadius: 14 }]}>
          <TextInput
            style={[s.field, { flex: 1 }]}
            editable={!busy}
            value={password}
            onChangeText={setPassword}
            placeholder={creating ? "Пароль · 10–72 символа" : "Пароль"}
            accessibilityLabel="Пароль"
            secureTextEntry={!show}
            autoCorrect={false}
            spellCheck={false}
            autoCapitalize="none"
            textContentType={creating ? "newPassword" : "password"}
            placeholderTextColor="#a1b5b8"
          />
          <Pressable
            accessibilityLabel={show ? "Скрыть пароль" : "Показать пароль"}
            style={{ padding: 13 }}
            onPress={() => setShow(!show)}
          >
            {show ? (
              <EyeOff size={20} color={mint} />
            ) : (
              <Eye size={20} color={mint} />
            )}
          </Pressable>
        </View>
      )}
    </>
  );
}
function Panel({
  close,
  refresh,
}: {
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const [users, setUsers] = useState<Row[]>([]);
  const [selected, select] = useState<Row>();
  const [value, setValue] = useState("");
  const [search, setSearch] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tab, setTab] = useState("Квоты");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollView>(null);
  async function run(action: string) {
    setBusy(true);
    setMessage("");
    try {
      const fields =
        action === "set"
          ? {
              amount: Number(value),
              expected: selected?.revision,
              target: selected?.user_id,
            }
          : action === "create"
            ? { email, password }
            : action === "enroll"
              ? { email }
              : {};
      const { users: rows } = await call<{ users: Row[] }>(action, fields);
      setUsers(rows);
      const current = rows.find((row) =>
        action === "create" || action === "enroll"
          ? row.email.toLowerCase() === email.trim().toLowerCase()
          : row.user_id === selected?.user_id,
      );
      select(current);
      setValue(current ? String(current.balance) : "");
      if (action !== "list") {
        setMessage(
          action === "set"
            ? "Остаток сохранён"
            : "Пользователь добавлен. Установите остаток.",
        );
        setTab("Квоты");
        setPassword("");
        setEmail("");
        setSearch("");
        await refresh();
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Не удалось обновить данные");
      if (action === "create" && e instanceof LumaAccessError &&
          (e.reason === "create" || e.reason === "enroll")) {
        setTab("Подключить");
        setPassword("");
      }
    } finally {
      setBusy(false);
      scroll.current?.scrollTo({ y: 0 });
    }
  }
  useEffect(() => {
    void run("list");
  }, []);
  return (
    <NavigationModal visible title={tab === "Промпты" ? "Промпты" : "Пользователи"} backLabel="Вернуться в студию" onBack={close}
      backTestID="users-back" action={tab !== "Промпты" &&
        <Pressable style={s.headerAction} disabled={busy} onPress={() => run("list")}
          accessibilityRole="button" accessibilityLabel="Обновить список">
          <RefreshCw size={20} color={mint} />
        </Pressable>
      }>
      <KeyboardAvoidingView behavior={keyboardBehavior} style={{ flex: 1 }}>
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          contentContainerStyle={s.body}
        >
          <View style={[s.row, { flexWrap: "wrap" }]}>
            {["Квоты", "Создать", "Подключить", "Промпты"].map((label) => (
              <Pressable
                key={label}
                disabled={busy}
                style={[s.tab, tab === label && { backgroundColor: "#21463f" }]}
                onPress={() => {
                  Keyboard.dismiss();
                  setTab(label);
                  setMessage("");
                  setPassword("");
                }}
              >
                <Text
                  style={{
                    color: tab === label ? mint : "white",
                    fontWeight: "600",
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
          {busy && <ActivityIndicator color={mint} />}
          {!!message && (
            <Text accessibilityRole="alert" style={s.note}>
              {message}
            </Text>
          )}
          {tab === "Промпты" ? <PromptCatalogAdmin token={token} /> : tab === "Квоты" ? (
            <>
              {selected && (
                <View style={s.card}>
                  <Text style={s.label}>{selected.email}</Text>
                  <Text style={s.note}>
                    Сейчас доступно {selected.balance} · без срока
                  </Text>
                  <TextInput
                    keyboardType="number-pad"
                    accessibilityLabel="Новый остаток"
                    placeholder="Новый остаток"
                    placeholderTextColor="#a1b5b8"
                    value={value}
                    editable={!busy}
                    onChangeText={setValue}
                    style={s.field}
                  />
                  <View style={s.row}>
                    {[5, 10, 50].map((n) => (
                      <Pressable
                        key={n}
                        disabled={busy}
                        style={s.tab}
                        onPress={() =>
                          setValue(String((Number(value) || 0) + n))
                        }
                      >
                        <Text style={{ color: mint }}>+{n}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Button
                    label="Установить остаток"
                    disabled={
                      busy ||
                      !/^\d{1,7}$/.test(value) ||
                      Number(value) > 1000000 ||
                      Number(value) === selected.balance
                    }
                    onPress={() => run("set")}
                  />
                </View>
              )}
              <TextInput
                placeholder="Поиск по email"
                placeholderTextColor="#a1b5b8"
                autoCapitalize="none"
                style={s.field}
                value={search}
                onChangeText={setSearch}
              />
              {users
                .filter((x) =>
                  x.email.toLowerCase().includes(search.trim().toLowerCase()),
                )
                .map((x) => (
                  <Pressable
                    key={x.user_id}
                    disabled={busy}
                    style={[s.row, { paddingVertical: 12 }]}
                    onPress={() => {
                      select(x);
                      setValue(String(x.balance));
                      setMessage("");
                      scroll.current?.scrollTo({ y: 0 });
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={s.label}>{x.email}</Text>
                      {x.is_admin && <Text style={s.note}>Администратор</Text>}
                    </View>
                    <Text style={{ color: mint, fontWeight: "700" }}>
                      {x.balance}
                    </Text>
                    {x.user_id === selected?.user_id && (
                      <Check size={18} color={mint} />
                    )}
                  </Pressable>
                ))}
            </>
          ) : (
            <>
              <Text style={s.note}>
                {tab === "Создать"
                  ? "Создайте аккаунт в общей базе Supabase. Передайте пользователю email и пароль. Начальный остаток — 0."
                  : "Введите подтверждённый email существующего аккаунта Supabase. Пароль останется прежним."}
              </Text>
              <Credentials
                creating
                existing={tab === "Подключить"}
                {...{ email, setEmail, password, setPassword, busy }}
              />
              <Button
                disabled={
                  busy ||
                  !email.trim() ||
                  (tab === "Создать" &&
                    (password.length < 10 || password.length > 72))
                }
                label={
                  tab === "Создать"
                    ? "Создать пользователя"
                    : "Подключить к Luma"
                }
                onPress={() => run(tab === "Создать" ? "create" : "enroll")}
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </NavigationModal>
  );
}
export default function Access({ children }: GateProps) {
  const [profile, setProfile] = useState<Profile & {accountId?: string}>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [panel, setPanel] = useState(false);
  const [retryAccess, setRetryAccess] = useState(false);
  const loginLock = useRef(false);
  const [busy, setBusy] = useState(false);
  const epoch = useRef(0);
  async function logout() {
    epoch.current++;
    setPanel(false);
    setProfile(undefined);
    setRetryAccess(false);
    setPassword("");
    setBusy(true);
    try {
      await supa.auth.signOut({ scope: "local" });
    } finally {
      setBusy(false);
    }
  }
  async function loadProfile(freshToken?: string) {
    const rev = epoch.current;
    try {
      const next = await call<Profile>("me", {}, freshToken);
      // Get the authenticated ID for local storage; a gallery lookup must not block login.
      const accountId = await supa.auth.getSession().then(({ data }) => data.session?.user.id).catch(() => undefined);
      if (rev === epoch.current) {
        setProfile({ ...next, accountId });
        setRetryAccess(false);
        setError("");
      }
    } catch (e) {
      if (rev !== epoch.current) return;
      const kind = e instanceof LumaAccessError ? e.kind : "unavailable";
      const message = e instanceof Error ? e.message : "Не удалось проверить доступ к Luma.";
      if (kind === "session" || kind === "membership") {
        try { await logout(); } catch {}
        setError(message);
      } else {
        setError(message);
        if (!profile) setRetryAccess(true);
      }
    }
  }
  async function refresh() { await loadProfile(); }
  useEffect(() => {
    if (!profile) return;
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => listener.remove();
  }, [!!profile]);
  async function login() {
    if (loginLock.current || !email.trim() || !password) return;
    loginLock.current = true;
    setError("");
    setRetryAccess(false);
    setBusy(true);
    try {
      const result = await signInLuma((input) => supa.auth.signInWithPassword(input), email, password);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setPassword("");
      await loadProfile(result.token);
    } catch {
      setError("Сервис входа недоступен. Проверьте интернет и повторите попытку.");
    } finally {
      loginLock.current = false;
      setBusy(false);
    }
  }
  async function retryProfile() {
    if (loginLock.current) return;
    loginLock.current = true;
    setBusy(true);
    try { await loadProfile(); }
    finally { loginLock.current = false; setBusy(false); }
  }
  if (!profile)
    return (
      <SafeAreaView style={s.screen}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={keyboardBehavior}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              s.body,
              { flexGrow: 1, justifyContent: "center", gap: 18 },
            ]}
          >
            <Image
              source={require("../assets/icon.png")}
              style={{ height: 86, width: 86, borderRadius: 23 }}
            />
            <Text style={[s.title, { fontSize: 36 }]}>Luma</Text>
            <Text style={s.note}>
              Используйте общий аккаунт Luma / Vizum. Для входа в студию администратор должен отдельно подключить аккаунт к Luma.
            </Text>
            <Credentials
              {...{ email, password, setPassword, busy }}
              setEmail={(value) => { setEmail(value); setRetryAccess(false); setError(""); }}
            />
            {!!error && (
              <Text style={{ color: "#ffafa4" }} accessibilityRole="alert">
                {error}
              </Text>
            )}
            <Button
              disabled={busy || !email.trim() || !password}
              label={busy ? "Входим…" : "Войти"}
              onPress={login}
            />
            {retryAccess && <Button disabled={busy} label="Повторить проверку доступа" onPress={retryProfile} />}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  return (
    <>
      {children({
        balance: profile.balance,
        accountId: profile.accountId,
        token,
        refresh,
        controls: (locked) => (
          <View style={{ gap: 6 }}>
            <View style={s.row}>
              <Pressable
                style={{ flex: 1 }}
                disabled={locked}
                onPress={refresh}
              >
                <Text style={{ color: mint, fontWeight: "700" }}>
                  Осталось генераций · {profile.balance} ↻
                </Text>
                <Text numberOfLines={1} style={s.note}>
                  {profile.email}
                </Text>
              </Pressable>
              {profile.is_admin && (
                <Pressable
                  disabled={locked}
                  accessibilityLabel="Пользователи"
                  style={s.icon}
                  onPress={() => { Keyboard.dismiss(); setPanel(true); }}
                >
                  <Users size={20} color={mint} />
                </Pressable>
              )}
              <Pressable
                accessibilityLabel="Выйти"
                disabled={locked}
                style={s.icon}
                onPress={logout}
              >
                <LogOut size={20} color="white" />
              </Pressable>
            </View>
            {!!error && <Text style={s.note}>{error}</Text>}
          </View>
        ),
      })}
      {panel && profile.is_admin && (
        <Panel close={() => setPanel(false)} refresh={refresh} />
      )}
    </>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ink },
  headerAction: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
  body: {
    padding: 22,
    gap: 16,
    width: "100%",
    maxWidth: 550,
    alignSelf: "center",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  card: { padding: 15, gap: 13, backgroundColor: "#102026", borderRadius: 18 },
  field: {
    backgroundColor: slate,
    color: "white",
    fontSize: 16,
    padding: 15,
    borderRadius: 14,
    minHeight: 52,
  },
  label: { color: "white", fontSize: 16, fontWeight: "600" },
  title: { fontSize: 24, fontWeight: "800", color: "white" },
  note: { fontSize: 14, color: "#adc0c5", lineHeight: 20 },
  button: {
    backgroundColor: mint,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 54,
  },
  icon: { backgroundColor: slate, padding: 12, borderRadius: 14 },
  tab: {
    backgroundColor: slate,
    flexGrow: 1,
    borderRadius: 13,
    minHeight: 43,
    alignItems: "center",
    justifyContent: "center",
  },
});
