import { useState, useEffect, useRef } from "react";
import {
  AppState,
  Share,
  Alert,
  View,
  Text,
  Image,
  TextInput,
  ScrollView,
  Modal,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { createClient } from "@supabase/supabase-js";
import {
  LogOut,
  Ticket,
  Users,
  RefreshCw,
  ChevronLeft,
  Check,
  Eye,
  EyeOff,
} from "lucide-react-native";
import type { GateProps } from "./accessTypes";
import { iosEndpoint } from "../client";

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
type Profile = {
  user_id: string;
  video_balance: number;
  email: string;
  balance: number;
  is_admin: boolean;
};
type Row = Profile & { user_id: string; revision: number };
async function token() {
  const { data, error } = await supa.auth.getSession();
  if (error || !data.session?.access_token) throw Error("Войдите заново.");
  return data.session.access_token;
}
async function call<T>(
  action: string,
  fields: Record<string, unknown> = {},
): Promise<T> {
  const res = await fetch(iosEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (await token()),
    },
    body: JSON.stringify({ action, ...fields }),
  });
  const body = await res.json().catch(() => ({}));
  if (res.ok) return body;
  if (res.status === 401) throw Error("Сессия истекла. Войдите заново.");
  if (res.status === 403)
    throw Error("Доступ к Luma не предоставлен. Обратитесь к администратору.");
  if (body.reason === "invalid_code")
    throw Error("Промокод неверен, отключён или уже использован.");
  if (body.reason === "stale")
    throw Error("Остаток изменился. Обновите список и повторите.");
  if (body.reason === "create")
    throw Error(
      "Проверьте пароль и email. Если аккаунт уже есть, выберите «Подключить».",
    );
  if (body.reason === "enroll")
    throw Error(
      "Проверьте, что email подтверждён в Supabase и ещё не добавлен в Luma.",
    );
  throw Error("Не удалось выполнить запрос. Проверьте соединение и данные.");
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
type Code = {
  code: string;
  photos: number;
  videos: number;
  used_at: string | null;
  disabled: boolean;
};
function Credits({
  photos,
  videos,
  setPhotos,
  setVideos,
  busy,
}: {
  photos: string;
  videos: string;
  setPhotos: (n: string) => void;
  setVideos: (n: string) => void;
  busy: boolean;
}) {
  return (
    <View style={s.row}>
      {[photos, videos].map((n, i) => (
        <View key={i} style={{ flex: 1, gap: 8 }}>
          <Text style={s.label}>{i ? "Видео" : "Фото"}</Text>
          <TextInput
            accessibilityLabel={i ? "Квота видео" : "Квота фото"}
            keyboardType="number-pad"
            value={n}
            onChangeText={i ? setVideos : setPhotos}
            editable={!busy}
            maxLength={7}
            style={s.field}
            selectTextOnFocus
          />
          <View style={s.row}>
            {[1, 10].map((delta) => (
              <Pressable
                disabled={busy}
                style={s.tab}
                key={delta}
                onPress={() =>
                  (i ? setVideos : setPhotos)(String((Number(n) || 0) + delta))
                }
              >
                <Text style={{ color: mint }}>+{delta}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
function Codes() {
  const [photos, setPhotos] = useState("1");
  const [videos, setVideos] = useState("0");
  const [codes, setCodes] = useState<Code[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function run(action: string, code?: string) {
    setBusy(true);
    setMessage("");
    try {
      const result = await call<{ codes: Code[] }>(action, {
        code,
        photos: Number(photos),
        videos: Number(videos),
      });
      setCodes(result.codes);
      if (action === "issue")
        setMessage("Промокод создан. Поделитесь им с получателем.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Не удалось загрузить коды");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run("codes");
  }, []);
  return (
    <>
      <View style={s.card}>
        <Text style={s.label}>Одноразовый промокод</Text>
        <Text style={s.note}>
          Получатель сможет активировать код один раз. До 10 000 генераций
          каждого типа.
        </Text>
        <Credits {...{ photos, videos, setPhotos, setVideos, busy }} />
        <Button
          disabled={
            busy ||
            ![photos, videos].every(
              (n) => /^\d+$/.test(n) && Number(n) <= 10000,
            ) ||
            Number(photos) + Number(videos) < 1
          }
          label="Выпустить код"
          onPress={() => run("issue")}
        />
      </View>
      {!!message && <Text style={s.note}>{message}</Text>}
      {codes.map((item) => (
        <View key={item.code} style={s.card}>
          <Text selectable style={s.label}>
            {item.code}
          </Text>
          <Text style={s.note}>
            Фото +{item.photos} · Видео +{item.videos}
          </Text>
          {item.used_at || item.disabled ? (
            <Text style={s.note}>
              {item.used_at ? "Использован" : "Отключён"}
            </Text>
          ) : (
            <View style={s.row}>
              <Pressable
                style={s.tab}
                onPress={() =>
                  Share.share({ message: item.code }).catch(() =>
                    Alert.alert("Скопируйте код вручную"),
                  )
                }
              >
                <Text style={{ color: mint }}>Поделиться</Text>
              </Pressable>
              <Pressable
                style={s.tab}
                disabled={busy}
                onPress={() =>
                  Alert.alert("Отключить код?", item.code, [
                    { text: "Отмена" },
                    {
                      text: "Отключить",
                      style: "destructive",
                      onPress: () => run("disable", item.code),
                    },
                  ])
                }
              >
                <Text style={{ color: "#ffafa4" }}>Отключить</Text>
              </Pressable>
            </View>
          )}
        </View>
      ))}
    </>
  );
}
function Redeem({
  refresh,
  close,
}: {
  refresh: () => Promise<void>;
  close: () => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function activate() {
    setBusy(true);
    try {
      const data = await call<{ photos: number; videos: number }>("redeem", {
        code: code.trim(),
      });
      setCode("");
      setMessage(
        "Начислено · фото +" + data.photos + " · видео +" + data.videos,
      );
      await refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Ошибка активации");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal visible onRequestClose={close} animationType="slide">
      <SafeAreaView style={s.screen}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.body}
        >
          <View style={s.row}>
            <Pressable
              onPress={close}
              hitSlop={10}
              accessibilityLabel="К студии"
            >
              <ChevronLeft color={mint} />
            </Pressable>
            <Text style={s.title}>Промокод</Text>
          </View>
          <TextInput
            value={code}
            editable={!busy}
            onChangeText={(v) => setCode(v.replace(/[\s-]/g, "").toUpperCase())}
            placeholder="Введите код"
            autoCorrect={false}
            autoCapitalize="characters"
            placeholderTextColor="#a1b5b8"
            style={s.field}
          />
          <Button
            label="Активировать"
            onPress={activate}
            disabled={busy || !code}
          />
          {!!message && <Text style={s.note}>{message}</Text>}
        </ScrollView>
      </SafeAreaView>
    </Modal>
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
  const [videos, setVideos] = useState("");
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
              videos: Number(videos),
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
      setVideos(current ? String(current.video_balance) : "");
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
    } finally {
      setBusy(false);
      scroll.current?.scrollTo({ y: 0 });
    }
  }
  useEffect(() => {
    void run("list");
  }, []);
  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.body}
        >
          <View style={s.row}>
            <Pressable
              onPress={close}
              hitSlop={10}
              accessibilityLabel="К студии"
            >
              <ChevronLeft color={mint} />
            </Pressable>
            <Text style={[s.title, { flex: 1 }]}>Пользователи</Text>
            <Pressable
              disabled={busy}
              onPress={() => run("list")}
              hitSlop={10}
              accessibilityLabel="Обновить список"
            >
              <RefreshCw size={20} color={mint} />
            </Pressable>
          </View>
          <View style={[s.row, { flexWrap: "wrap" }]}>
            {["Квоты", "Создать", "Подключить", "Коды"].map((label) => (
              <Pressable
                key={label}
                disabled={busy}
                style={[s.tab, tab === label && { backgroundColor: "#21463f" }]}
                onPress={() => {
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
          {tab === "Коды" ? (
            <Codes />
          ) : tab === "Квоты" ? (
            <>
              {selected && (
                <View style={s.card}>
                  <Text style={s.label}>{selected.email}</Text>
                  <Text style={s.note}>
                    Фото {selected.balance} · Видео {selected.video_balance} ·
                    без срока
                  </Text>
                  <Credits
                    photos={value}
                    setPhotos={setValue}
                    {...{ videos, setVideos, busy }}
                  />
                  <Button
                    label="Установить остаток"
                    disabled={
                      busy ||
                      !/^\d{1,7}$/.test(value) ||
                      Number(value) > 1000000 ||
                      !/^\d{1,7}$/.test(videos) ||
                      Number(videos) > 1000000 ||
                      (Number(value) === selected.balance &&
                        Number(videos) === selected.video_balance)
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
                      setVideos(String(x.video_balance));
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
                      Фото {x.balance} · Видео {x.video_balance}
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
    </SafeAreaView>
  );
}
export default function Access({ children }: GateProps) {
  const [profile, setProfile] = useState<Profile>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [redeem, setRedeem] = useState(false);
  const [panel, setPanel] = useState(false);
  const [busy, setBusy] = useState(false);
  const epoch = useRef(0);
  async function logout() {
    epoch.current++;
    setPanel(false);
    setRedeem(false);
    setProfile(undefined);
    setPassword("");
    setBusy(true);
    try {
      await supa.auth.signOut({ scope: "local" });
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    const rev = epoch.current;
    try {
      const next = await call<Profile>("me");
      if (rev === epoch.current) {
        setProfile(next);
        setError("");
      }
    } catch (e) {
      if (rev === epoch.current) {
        setError(e instanceof Error ? e.message : "Войдите заново");
        if (e instanceof Error && /Сессия|Доступ|Войдите/.test(e.message))
          await logout();
      }
    }
  }
  useEffect(() => {
    if (!profile) return;
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => listener.remove();
  }, [!!profile]);
  async function login() {
    setError("");
    setBusy(true);
    try {
      const { error } = await supa.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setError(
          error.status === 429
            ? "Слишком много попыток. Попробуйте позже."
            : "Проверьте email и пароль.",
        );
        return;
      }
      setPassword("");
      await refresh();
    } catch {
      setError("Проверьте подключение к интернету.");
    } finally {
      setBusy(false);
    }
  }
  if (!profile)
    return (
      <SafeAreaView style={s.screen}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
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
              Войдите с email и паролем, которые выдал администратор.
            </Text>
            <Credentials
              {...{ email, setEmail, password, setPassword, busy }}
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
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  return (
    <>
      {children({
        balance: profile.balance,
        owner: profile.user_id,
        videos: profile.video_balance,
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
                  Фото {profile.balance} · Видео {profile.video_balance} ↻
                </Text>
                <Text numberOfLines={1} style={s.note}>
                  {profile.email}
                </Text>
              </Pressable>
              <Pressable
                disabled={locked}
                style={s.icon}
                accessibilityLabel="Промокод"
                onPress={() => setRedeem(true)}
              >
                <Ticket size={20} color={mint} />
              </Pressable>
              {profile.is_admin && (
                <Pressable
                  disabled={locked}
                  accessibilityLabel="Пользователи"
                  style={s.icon}
                  onPress={() => setPanel(true)}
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
      {redeem && <Redeem refresh={refresh} close={() => setRedeem(false)} />}
      {panel && profile.is_admin && (
        <Modal visible onRequestClose={() => setPanel(false)}>
          <Panel close={() => setPanel(false)} refresh={refresh} />
        </Modal>
      )}
    </>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ink },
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
