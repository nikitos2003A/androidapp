import { useAccount } from "../account";
import React, { useRef, useState, useEffect } from "react";
import {
  View,
  TextInput,
  ScrollView,
  Image,
  ActivityIndicator,
  Keyboard,
} from "react-native";
import { Sparkles, Share2, Image as Picture } from "lucide-react-native";
import { Screen, Header, T, Button, row, glass, mint } from "../ui";
import { post } from "../client";
import { exportImage } from "../platform/device";
export default function Studio() {
  const { live: api, t, prefs } = useAccount();
  const [prompt, set] = useState(""),
    [uri, preview] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  const task = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      task.current?.abort();
      task.current = null;
    },
    [],
  );
  async function generate() {
    if (!prompt.trim() || task.current || !api) return;
    Keyboard.dismiss();
    wait(true);
    warn("");
    preview("");
    const controller = new AbortController();
    task.current = controller;
    const timer = setTimeout(() => controller.abort(), 155000);
    try {
      const result = await post("/images", { prompt }, controller.signal);
      if (!result.uri) throw Error("Image unavailable.");
      if (task.current === controller) preview(result.uri);
    } catch (e) {
      if (task.current === controller)
        warn(e instanceof Error ? e.message : "Generation failed.");
    } finally {
      clearTimeout(timer);
      if (task.current === controller) {
        task.current = null;
        wait(false);
      }
    }
  }
  return (
    <Screen>
      <Header />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 24,
          gap: 16,
          paddingBottom: 24,
        }}
      >
        <T bold size={28}>
          Generate image
        </T>
        <View
          style={{
            aspectRatio: 1,
            backgroundColor: glass,
            borderRadius: 26,
            alignItems: "center",
            justifyContent: "center",
            gap: 14,
            overflow: "hidden",
          }}
        >
          {busy ? (
            <>
              <ActivityIndicator color={mint} size="large" />
              <T>Creating your image…</T>
            </>
          ) : uri ? (
            <Image
              accessibilityLabel={t("Generated image", "Созданное изображение")}
              source={{ uri }}
              resizeMode="contain"
              style={{ width: "100%", height: "100%" }}
              onError={() => {
                preview("");
                warn("Unable to load this image.");
              }}
            />
          ) : (
            <>
              <Picture color={mint} size={52} strokeWidth={1.3} />
              <T color="#b4c7ce">Square · 1024 × 1024</T>
            </>
          )}
        </View>
        {!!uri && (
          <Button
            label="Share image"
            style={{ ...row, padding: 12 }}
            onPress={() =>
              exportImage(uri).catch(() => warn("Sharing unavailable."))
            }
          >
            <Share2 size={18} color="white" />
            <T>Share / Save</T>
          </Button>
        )}
        <TextInput
          accessibilityLabel={t("Image description", "Описание изображения")}
          placeholder={t(
            "Describe the image you want…",
            "Опишите изображение…",
          )}
          placeholderTextColor="#a4b6c4"
          multiline
          maxLength={3000}
          editable={!busy}
          value={prompt}
          onChangeText={set}
          style={{
            fontFamily: prefs.ru ? undefined : "Urbanist_400Regular",
            fontSize: 17,
            minHeight: 110,
            textAlignVertical: "top",
            padding: 18,
            borderRadius: 20,
            backgroundColor: glass,
            color: "white",
          }}
        />
        {!prompt && (
          <Button
            label="Try example"
            onPress={() =>
              set(
                t(
                  "A tiny sailboat floating through a sea of stars, teal and gold gouache",
                  "Маленький парусник в море звёзд, бирюзовая и золотая гуашь",
                ),
              )
            }
            style={{ padding: 12 }}
          >
            <T color={mint}>Try a sample prompt</T>
          </Button>
        )}
        {!api && (
          <T color="#b4c7ce">
            {t(
              "Sign in to generate images.",
              "Войдите в профиль для создания изображений.",
            )}
          </T>
        )}
        {!!error && <T color="#ffbebb">{error}</T>}
        {busy ? (
          <Button
            label="Cancel"
            style={{ padding: 15 }}
            onPress={() => {
              task.current?.abort();
              task.current = null;
              wait(false);
            }}
          >
            <T>Cancel</T>
          </Button>
        ) : (
          <Button
            label="Generate"
            disabled={!api || !prompt.trim()}
            onPress={generate}
            style={{
              ...row,
              padding: 16,
              backgroundColor: "#168471",
              opacity: api && prompt.trim() ? 1 : 0.5,
            }}
          >
            <Sparkles color="white" size={20} />
            <T bold>Generate</T>
          </Button>
        )}
      </ScrollView>
    </Screen>
  );
}
