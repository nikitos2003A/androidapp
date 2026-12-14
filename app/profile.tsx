import React, { useState } from "react";
import { View, ScrollView, TextInput, Switch } from "react-native";
import { Check, UserRound, LogOut } from "lucide-react-native";
import { Button, Screen, Header, T, glass, mint, row } from "../ui";
import { useAccount } from "../account";
import { useChat } from "../conversation";
export default function Profile() {
  const { user, prefs, t, account, address, update } = useAccount();
  const { clear } = useChat();
  const [name, setName] = useState(user?.name || prefs.guest),
    [url, setUrl] = useState(prefs.address),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [register, choose] = useState(false),
    [busy, wait] = useState(false),
    [notice, say] = useState(""),
    [confirm, ask] = useState(false);
  const field = {
    fontSize: 16,
    color: "white",
    padding: 14,
    backgroundColor: glass,
    borderRadius: 14,
  };
  const card = {
    backgroundColor: glass,
    borderRadius: 22,
    padding: 16,
    gap: 12,
  };
  const action = { ...row, padding: 14, backgroundColor: "#168471" };
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    say("");
    try {
      await fn();
      say(t("Saved", "Готово"));
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      say(
        code === "401"
          ? t(
              "Check your email and password or sign in again.",
              "Проверьте почту и пароль или войдите заново.",
            )
          : code === "409"
            ? t("Email already in use.", "Эта почта уже зарегистрирована.")
            : code === "url"
              ? t("Use an HTTPS address.", "Введите адрес с HTTPS.")
              : code === "400"
                ? t(
                    "Check name, email and password (8–128 characters).",
                    "Проверьте имя, почту и пароль (8–128 символов).",
                  )
                : code === "429"
                  ? t("Try again in a minute.", "Попробуйте через минуту.")
                  : t(
                      "Server unavailable.",
                      "Не удалось подключиться к серверу.",
                    ),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <Screen>
      <Header />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 22,
          paddingBottom: 36,
          gap: 16,
        }}
      >
        <View style={row}>
          <UserRound color={mint} />
          <T bold size={26}>
            {t("Profile", "Профиль")}
          </T>
        </View>
        <View style={card}>
          <T color={mint}>{user?.email || t("Guest", "Гость")}</T>
          <TextInput
            style={field}
            accessibilityLabel={t("Name", "Имя")}
            maxLength={32}
            placeholderTextColor="#b6c1cc"
            placeholder={t("Your name", "Ваше имя")}
            value={name}
            onChangeText={setName}
          />
          <Button
            label={t("Save name", "Сохранить имя")}
            disabled={busy}
            style={action}
            onPress={() =>
              run(async () => {
                if (user) await account("profile", { name: name.trim() });
                else update({ guest: name.trim() });
              })
            }
          >
            <Check color="white" size={18} />
            <T>{t("Save name", "Сохранить имя")}</T>
          </Button>
          {user ? (
            <Button
              label={t("Log out", "Выйти")}
              disabled={busy}
              style={{ ...row, padding: 12 }}
              onPress={() =>
                run(async () => {
                  await account("logout");
                })
              }
            >
              <LogOut size={18} color="white" />
              <T>{t("Log out", "Выйти")}</T>
            </Button>
          ) : null}
        </View>
        {!!notice && (
          <T accessibilityLiveRegion="polite" color={mint}>
            {notice}
          </T>
        )}
        <View style={card}>
          <T bold size={19}>
            {t("Settings", "Настройки")}
          </T>
          <View style={row}>
            {[true, false].map((ru) => (
              <Button
                key={String(ru)}
                label={ru ? "Русский" : "English"}
                style={{
                  flex: 1,
                  padding: 12,
                  backgroundColor: ru === prefs.ru ? "#168471" : glass,
                }}
                onPress={() => {
                  say("");
                  update({ ru });
                }}
              >
                <T>{ru ? "Русский" : "English"}</T>
              </Button>
            ))}
          </View>
          <View style={row}>
            <T style={{ flex: 1 }}>
              {t("Save chat on device", "Сохранять чат на устройстве")}
            </T>
            <Switch
              accessibilityLabel={t("Save history", "Сохранять историю")}
              value={prefs.history}
              onValueChange={(history) => update({ history })}
            />
          </View>
          <T color="#bdcad4" size={13}>
            {t(
              "Turning this off removes the saved copy of this chat.",
              "При отключении сохранённая копия этого чата удалится.",
            )}
          </T>
          <Button
            style={{ padding: 10 }}
            label={t("Clear chat", "Очистить чат")}
            onPress={() => ask(true)}
          >
            <T color="#ffbebb">{t("Clear chat", "Очистить чат")}</T>
          </Button>
          {confirm && (
            <View style={row}>
              <Button
                label={t("Delete", "Удалить")}
                style={{ padding: 12, flex: 1 }}
                onPress={() => {
                  clear();
                  ask(false);
                  say(t("Chat cleared", "Чат очищен"));
                }}
              >
                <T>{t("Delete", "Удалить")}</T>
              </Button>
              <Button
                label={t("Cancel", "Отмена")}
                style={{ padding: 12, flex: 1 }}
                onPress={() => ask(false)}
              >
                <T>{t("Cancel", "Отмена")}</T>
              </Button>
            </View>
          )}
        </View>
        {!user && (
          <View style={card}>
            <T bold size={19}>
              {t("Luma server", "Сервер Luma")}
            </T>
            <T color="#bdcad4" size={14}>
              {t(
                "Use a trusted Luma server for accounts and AI. Leave blank for demo.",
                "Для входа и ИИ укажите доверенный сервер Luma. Для демо оставьте поле пустым.",
              )}
            </T>
            <TextInput
              style={field}
              accessibilityLabel="URL"
              autoCapitalize="none"
              autoCorrect={false}
              placeholderTextColor="#b6c1cc"
              placeholder="https://…"
              value={url}
              onChangeText={setUrl}
            />
            <Button
              label={t("Apply", "Применить")}
              style={action}
              disabled={busy}
              onPress={() =>
                run(async () => {
                  await address(url);
                  setPassword("");
                })
              }
            >
              <T>{t("Apply", "Применить")}</T>
            </Button>
            {!!prefs.address && (
              <>
                <T bold size={19}>
                  {register
                    ? t("Register", "Регистрация")
                    : t("Sign in", "Вход")}
                </T>
                <TextInput
                  style={field}
                  accessibilityLabel="Email"
                  placeholder="Email"
                  placeholderTextColor="#b6c1cc"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  value={email}
                  onChangeText={setEmail}
                />
                {register && (
                  <TextInput
                    style={field}
                    maxLength={32}
                    placeholderTextColor="#b6c1cc"
                    placeholder={t("Your name", "Ваше имя")}
                    value={name}
                    onChangeText={setName}
                  />
                )}
                <TextInput
                  secureTextEntry
                  style={field}
                  placeholderTextColor="#b6c1cc"
                  placeholder={t(
                    "Password (8+ characters)",
                    "Пароль от 8 символов",
                  )}
                  value={password}
                  onChangeText={setPassword}
                />
                <Button
                  label={t("Continue", "Продолжить")}
                  style={action}
                  disabled={
                    busy || url.trim().replace(/\/+$/, "") !== prefs.address
                  }
                  onPress={() =>
                    run(async () => {
                      await account(register ? "register" : "login", {
                        email: email.trim(),
                        password,
                        name: name.trim(),
                      });
                      setPassword("");
                    })
                  }
                >
                  <T>{busy ? "…" : t("Continue", "Продолжить")}</T>
                </Button>
                <Button
                  label={t("Switch mode", "Сменить режим")}
                  style={{ padding: 12 }}
                  onPress={() => {
                    choose(!register);
                    say("");
                  }}
                >
                  <T>
                    {register
                      ? t("I have an account", "Уже есть аккаунт")
                      : t("Create account", "Создать аккаунт")}
                  </T>
                </Button>
                {!!notice && <T color={mint}>{notice}</T>}
              </>
            )}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
