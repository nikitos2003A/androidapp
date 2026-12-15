import { useState, useRef } from "react";
import { requireNativeModule } from "expo-modules-core";
import { shareAsync } from "expo-sharing";
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Clapperboard, Play, Share2, Film } from "lucide-react-native";
import { iosEndpoint } from "../client";
import type { MovieProps } from "./movie";
const mint = "#89f3ce",
  ink = "#091318",
  slate = "#19292f";
type Scene = { story: string };
type Engine = {
  render: (source: string) => Promise<string>;
  preview: (uri: string) => Promise<void>;
};
const example =
  "Красный парусник плывёт по волнам на закате. На горизонте горы, в небе облака и птицы. Стиль бумажной аппликации.";
export default function Movie({ access, busy, setBusy }: MovieProps) {
  const [prompt, setPrompt] = useState("");
  const [scene, setScene] = useState<Scene>();
  const [file, setFile] = useState("");
  const [phase, setPhase] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function create() {
    if (lock.current || busy || (!scene && !prompt.trim())) return;
    lock.current = true;
    Keyboard.dismiss();
    setBusy(true);
    setError("");
    let plan = scene;
    try {
      const engine = requireNativeModule<Engine>("LumaVideo");
      if (!plan) {
        setPhase("Astra создаёт сцену…");
        const res = await fetch(iosEndpoint + "-video", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + (await access.token()),
          },
          body: JSON.stringify({ prompt: prompt.trim() }),
        });
        const data = await res.json().catch(() => ({}));
        if (data.reason === "balance") {
          setError("Генерации закончились. Обратитесь к администратору.");
          return;
        }
        if (data.reason === "refund") {
          setError("Не удалось вернуть квоту. Обратитесь к администратору.");
          return;
        }
        if (!res.ok || !data.scene) {
          setError(
            data.reason === "blocked"
              ? "Выберите другой сюжет."
              : "Не удалось создать сцену. Попробуйте позже или уточните описание.",
          );
          return;
        }
        plan = data.scene as Scene;
        setScene(plan);
      }
      setPhase("Собираем MP4 на устройстве…");
      const uri = await engine.render(JSON.stringify(plan));
      setFile(uri);
    } catch {
      setError(
        plan
          ? "Не удалось собрать видео. Освободите место и повторите сборку без списания квоты."
          : "Не удалось получить сцену. Проверьте соединение и остаток.",
      );
    } finally {
      if (!scene) await access.refresh();
      setBusy(false);
      lock.current = false;
      setPhase("");
    }
  }
  async function open(share: boolean) {
    setError("");
    try {
      if (share)
        await shareAsync(file, { mimeType: "video/mp4", UTI: "public.mpeg-4" });
      else await requireNativeModule<Engine>("LumaVideo").preview(file);
    } catch {
      setError("Не удалось открыть MP4. Повторите сборку.");
      setFile("");
    }
  }
  return (
    <View style={{ gap: 16 }}>
      <View style={s.card}>
        <View style={s.row}>
          <Clapperboard color={mint} size={25} />
          <Text style={s.title}>GPT-6.3-Astra</Text>
        </View>
        <Text style={s.body}>
          {scene?.story ||
            "Опишите сюжет и движение. Astra нарисует векторную сцену, а iPhone соберёт анимацию."}
        </Text>
        <Text style={{ color: mint, fontWeight: "600" }}>
          MP4 · 720 × 1280 · 6 секунд · без звука
        </Text>
      </View>
      {!scene && (
        <>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <Text style={s.title}>Сюжет</Text>
            <Text style={s.body}>{prompt.length} / 1200</Text>
          </View>
          <TextInput
            value={prompt}
            onChangeText={setPrompt}
            maxLength={1200}
            multiline
            editable={!busy}
            style={s.input}
            placeholderTextColor="#91a7af"
            placeholder="Что происходит в кадре?"
          />
          <Pressable disabled={busy} onPress={() => setPrompt(example)}>
            <Text style={{ color: mint }}>Взять пример с парусником</Text>
          </Pressable>
        </>
      )}
      {file ? (
        <>
          <Pressable style={s.button} onPress={() => open(false)}>
            <Play color={ink} />
            <Text style={s.dark}>Смотреть видео</Text>
          </Pressable>
          <Pressable
            style={[s.button, { backgroundColor: slate }]}
            onPress={() => open(true)}
          >
            <Share2 size={20} color="white" />
            <Text style={s.title}>Сохранить или поделиться</Text>
          </Pressable>
        </>
      ) : (
        <Pressable
          disabled={busy || !prompt.trim()}
          onPress={create}
          style={[s.button, (busy || !prompt.trim()) && { opacity: 0.6 }]}
        >
          {busy ? (
            <ActivityIndicator color={ink} />
          ) : (
            <Film color={ink} size={20} />
          )}
          <Text style={s.dark}>
            {phase || (scene ? "Повторить сборку" : "Создать видео")}
          </Text>
        </Pressable>
      )}
      {scene && !busy ? (
        <Pressable
          style={{ alignItems: "center", padding: 10 }}
          onPress={() => {
            setScene(undefined);
            setFile("");
            setError("");
          }}
        >
          <Text style={{ color: mint }}>Вернуться к описанию</Text>
        </Pressable>
      ) : (
        <Text style={s.body}>
          {busy
            ? "Оставьте приложение открытым."
            : "Один сценарий — одна единица квоты."}
        </Text>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: "#ffafa4" }}>
          {error}
        </Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { color: "white", fontWeight: "600", fontSize: 17 },
  body: { color: "#adc0c5", fontSize: 15, lineHeight: 21 },
  card: { padding: 20, gap: 14, backgroundColor: "#12302f", borderRadius: 20 },
  input: {
    height: 140,
    borderRadius: 16,
    backgroundColor: slate,
    color: "white",
    fontSize: 16,
    lineHeight: 22,
    padding: 15,
    textAlignVertical: "top",
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: mint,
    borderRadius: 17,
    minHeight: 56,
  },
  dark: { color: ink, fontSize: 16, fontWeight: "700" },
});
