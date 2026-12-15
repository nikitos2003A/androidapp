import { useState, useRef } from "react";
import {
  View,
  Text,
  Image,
  Pressable,
  StyleSheet,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Keyboard,
  ActivityIndicator,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Sparkles,
  Type,
  Image as Picture,
  ImagePlus,
  X,
  ArrowUpRight,
  Share2,
  ArrowLeft,
} from "lucide-react-native";
import * as Picker from "expo-image-picker";
import { imageData, generate, ratios, type Ratio, type Mode } from "../client";
import { exportImage, keyboardBehavior, insets } from "../platform/device";

const mint = "#89f3ce",
  ink = "#091318",
  slate = "#19292f",
  muted = "#adc0c5";
const sample =
  "Красный парусник на бирюзовом озере под тонким месяцем. Вдали снежные вершины. Японская гравюра на фактурной бумаге.";
const styles = ["Авто", "Фото", "Аниме", "3D", "Акварель"];
import Library, { archive, Gallery } from "../platform/library";
import Movie from "../platform/movie";
import Access from "../platform/access";
import type { MemberAccess } from "../platform/accessTypes";
export default function Home() {
  return <Access>{(access) => <Studio access={access} />}</Access>;
}
function Studio({ access }: { access?: MemberAccess }) {
  const [mode, setMode] = useState<Mode>("text");
  const [ratio, setRatio] = useState<Ratio>("1:1");
  const [video, setVideo] = useState(false);
  const edit = mode === "reference";
  const [draft, setDraft] = useState({ text: "", reference: "" });
  const prompt = draft[mode];
  const change = (value: string) =>
    setDraft((prev) => ({ ...prev, [mode]: value }));
  const [source, setSource] = useState<ReturnType<typeof imageData>>();
  const [example, setExample] = useState<ReturnType<typeof imageData>>();
  const [style, setStyle] = useState(styles[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const request = useRef<AbortController | null>(null);
  const scroll = useRef<ScrollView>(null);
  const disabled =
    busy || (edit ? !source || (!example && !prompt.trim()) : !prompt.trim());
  async function pick(setPhoto: typeof setSource) {
    setError("");
    try {
      const selection = await Picker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        base64: true,
        quality: 0.9,
      });
      if (!selection.canceled) setPhoto(imageData(selection.assets[0].base64));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось открыть галерею.");
    }
  }
  async function create() {
    if (disabled || request.current) return;
    Keyboard.dismiss();
    const task = new AbortController();
    request.current = task;
    setBusy(true);
    setError("");
    try {
      const uri = await generate(
        mode,
        prompt.trim() + (style === styles[0] ? "" : "\nСтиль: " + style),
        source?.data,
        task.signal,
        example?.data,
        access ? await access.token() : undefined,
        ratio,
      );
      if (!task.signal.aborted) {
        let output = uri;
        if (access)
          try {
            output = await archive(
              access.owner,
              uri,
              prompt.trim() || "По двум фотографиям",
              ratio,
            );
          } catch {
            setError(
              "Показан оригинал. Не удалось сохранить выбранный формат в историю.",
            );
          }
        setResult(output);
        scroll.current?.scrollTo({ y: 0 });
      }
    } catch (e) {
      if (!task.signal.aborted)
        setError(e instanceof Error ? e.message : "Ошибка генерации");
    } finally {
      if (access) await access.refresh();
      request.current = null;
      setBusy(false);
    }
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: ink }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={keyboardBehavior}>
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[s.body, insets]}
        >
          <View style={s.row}>
            <View style={s.logo}>
              <Sparkles size={22} color={ink} />
            </View>
            <Text style={s.brand}>Luma</Text>
            {access && (
              <View style={{ marginLeft: "auto" }}>
                <Library owner={access.owner} busy={busy} />
              </View>
            )}
          </View>
          {access?.controls(busy)}
          {access && (
            <View style={s.tabs}>
              {["Изображение", "Видео"].map((item, i) => (
                <Pressable
                  key={item}
                  disabled={busy}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: video === (i === 1) }}
                  style={[s.tab, video === (i === 1) && s.selected]}
                  onPress={() => setVideo(i === 1)}
                >
                  <Text
                    style={{
                      color: video === (i === 1) ? mint : muted,
                      fontWeight: "700",
                      fontSize: 16,
                    }}
                  >
                    {item}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          {access && (
            <View style={!video ? { display: "none" } : undefined}>
              <Movie access={access} busy={busy} setBusy={setBusy} />
            </View>
          )}
          {!video && (
            <>
              {result ? (
                <>
                  <Image
                    source={{ uri: result }}
                    style={s.output}
                    resizeMode="contain"
                    onError={() => setError("Не удалось показать результат.")}
                  />
                  <Pressable
                    style={s.action}
                    onPress={() =>
                      exportImage(result).catch(() =>
                        setError("Не удалось экспортировать файл."),
                      )
                    }
                  >
                    <Share2 color={ink} size={20} />
                    <Text style={s.dark}>
                      {Platform.OS === "web"
                        ? "Скачать"
                        : "Сохранить или поделиться"}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[s.action, { backgroundColor: slate }]}
                    onPress={() => {
                      setResult("");
                      setError("");
                    }}
                  >
                    <ArrowLeft color="white" size={19} />
                    <Text style={s.label}>Вернуться к описанию</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <View style={s.tabs}>
                    {(["text", "reference"] as const).map((m) => {
                      const Icon = m === "text" ? Type : Picture,
                        active = m === mode;
                      return (
                        <Pressable
                          key={m}
                          disabled={busy}
                          accessibilityRole="tab"
                          accessibilityState={{ selected: active }}
                          style={[s.tab, active && s.selected]}
                          onPress={() => {
                            setMode(m);
                            setError("");
                          }}
                        >
                          <Icon color={active ? mint : muted} size={17} />
                          <Text
                            style={{
                              fontWeight: "600",
                              color: active ? mint : muted,
                            }}
                          >
                            {m === "text" ? "По тексту" : "По референсу"}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {access && !edit && (
                    <Gallery
                      video={false}
                      busy={busy}
                      apply={(item) => {
                        change(item.prompt);
                        setRatio(item.ratio);
                        setStyle(styles[0]);
                        setError("");
                      }}
                    />
                  )}
                  {!edit ? (
                    <Pressable
                      disabled={busy}
                      onPress={() => change(sample)}
                      style={s.preview}
                    >
                      <Image
                        source={require("../assets/example.png")}
                        style={s.art}
                        resizeMode="cover"
                      />
                      <View style={s.badge}>
                        <Text style={s.small}>Взять описание</Text>
                        <ArrowUpRight color="white" size={16} />
                      </View>
                    </Pressable>
                  ) : (
                    <View style={{ gap: 10 }}>
                      <View style={[s.row, { alignItems: "flex-start" }]}>
                        {[
                          {
                            label: "1. Исходник",
                            action: "Выбрать фото",
                            photo: source,
                            setPhoto: setSource,
                          },
                          {
                            label: "2. Пример",
                            action: "Добавить пример",
                            photo: example,
                            setPhoto: setExample,
                          },
                        ].map(({ label, action, photo, setPhoto }) => (
                          <View key={label} style={{ flex: 1, gap: 9 }}>
                            <Text style={s.label}>{label}</Text>
                            <View style={[s.preview, { aspectRatio: 1 }]}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={
                                  photo ? "Заменить " + label : action
                                }
                                disabled={busy}
                                style={s.picker}
                                onPress={() => pick(setPhoto)}
                              >
                                {photo ? (
                                  <>
                                    <Image
                                      style={s.art}
                                      source={{ uri: photo.uri }}
                                      resizeMode="contain"
                                    />
                                    <View style={s.badge}>
                                      <Text style={s.small}>Заменить</Text>
                                    </View>
                                  </>
                                ) : (
                                  <>
                                    <ImagePlus size={28} color={mint} />
                                    <Text
                                      style={[s.small, { textAlign: "center" }]}
                                    >
                                      {action}
                                    </Text>
                                  </>
                                )}
                              </Pressable>
                              {photo && (
                                <Pressable
                                  disabled={busy}
                                  accessibilityRole="button"
                                  accessibilityLabel={"Убрать " + label}
                                  onPress={() => {
                                    setPhoto(undefined);
                                    setError("");
                                  }}
                                  style={[s.badge, { top: 8, height: 38 }]}
                                >
                                  <X color="white" size={20} />
                                </Pressable>
                              )}
                            </View>
                          </View>
                        ))}
                      </View>
                      <Text style={s.hint}>
                        Изменим первое фото по образцу второго. Можно
                        использовать только исходник и описание.
                      </Text>
                      <Text style={s.hint}>
                        JPG, PNG или WebP · до 5 МБ на фото
                      </Text>
                    </View>
                  )}
                  <View style={{ gap: 10 }}>
                    <View style={[s.row, { justifyContent: "space-between" }]}>
                      <Text style={s.label}>
                        {edit ? "Что изменить?" : "Описание"}
                      </Text>
                      <Text style={s.hint}>{prompt.length} / 2000</Text>
                    </View>
                    <TextInput
                      value={prompt}
                      onChangeText={change}
                      maxLength={2000}
                      multiline
                      editable={!busy}
                      style={s.input}
                      placeholderTextColor="#91a7af"
                      placeholder={
                        edit
                          ? example
                            ? "Необязательно. Например, перенеси только свет и цвета"
                            : "Например, сохрани композицию и добавь северное сияние"
                          : "Опишите сюжет, свет и детали…"
                      }
                    />
                  </View>
                  {access && (
                    <View style={{ gap: 10 }}>
                      <Text style={s.label}>Формат кадра</Text>
                      <View style={[s.row, { flexWrap: "wrap", gap: 6 }]}>
                        {ratios.map((r) => (
                          <Pressable
                            key={r}
                            accessibilityRole="button"
                            accessibilityState={{ selected: r === ratio }}
                            disabled={busy}
                            style={[s.chip, r === ratio && s.selected]}
                            onPress={() => setRatio(r)}
                          >
                            <Text style={{ color: r === ratio ? mint : muted }}>
                              {r}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  )}
                  <View style={{ gap: 10 }}>
                    <Text style={s.label}>Стиль</Text>
                    <View style={[s.row, { flexWrap: "wrap", gap: 6 }]}>
                      {styles.map((item) => (
                        <Pressable
                          disabled={busy}
                          key={item}
                          style={[s.chip, item === style && s.selected]}
                          onPress={() => setStyle(item)}
                        >
                          <Text
                            style={{ color: item === style ? mint : muted }}
                          >
                            {item}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                  <Pressable
                    disabled={disabled}
                    onPress={create}
                    style={[s.action, disabled && { opacity: 0.65 }]}
                  >
                    {busy ? (
                      <ActivityIndicator color={ink} />
                    ) : (
                      <Sparkles color={ink} size={20} />
                    )}
                    <Text style={s.dark}>
                      {busy ? "Создаём изображение…" : "Создать изображение"}
                    </Text>
                  </Pressable>
                  {busy ? (
                    <Pressable onPress={() => request.current?.abort()}>
                      <Text style={[s.hint, { textAlign: "center" }]}>
                        Прекратить ожидание · запрос продолжится
                      </Text>
                    </Pressable>
                  ) : (
                    <Text style={[s.hint, { textAlign: "center" }]}>
                      {edit
                        ? "Выбранные фото и описание отправятся в Nyxos при создании."
                        : access
                          ? "Одно изображение — одна единица квоты на фото."
                          : "Общий лимит для всех — 5 попыток в сутки."}
                    </Text>
                  )}
                </>
              )}
            </>
          )}
          {!video && !!error && (
            <Text
              accessibilityRole="alert"
              style={{ color: "#ffafa4", textAlign: "center" }}
            >
              {error}
            </Text>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  body: {
    width: "100%",
    maxWidth: 540,
    alignSelf: "center",
    paddingHorizontal: 18,
    gap: 18,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { backgroundColor: mint, padding: 8, borderRadius: 13 },
  brand: { fontSize: 29, fontWeight: "800", letterSpacing: -1, color: "white" },
  tabs: {
    flexDirection: "row",
    backgroundColor: slate,
    padding: 4,
    borderRadius: 16,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 13,
    minHeight: 44,
  },
  selected: {
    backgroundColor: "#21463f",
    borderWidth: 1,
    borderColor: "#417668",
  },
  art: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  preview: {
    aspectRatio: 1.35,
    backgroundColor: slate,
    borderRadius: 22,
    overflow: "hidden",
  },
  output: { aspectRatio: 1, borderRadius: 22, backgroundColor: slate },
  picker: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  badge: {
    position: "absolute",
    right: 12,
    bottom: 12,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: "#091318ce",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  small: { fontSize: 13, fontWeight: "600", color: "white" },
  hint: { fontSize: 13, lineHeight: 18, color: muted },
  label: { color: "white", fontSize: 17, fontWeight: "600" },
  input: {
    height: 110,
    padding: 15,
    textAlignVertical: "top",
    borderRadius: 16,
    backgroundColor: slate,
    color: "white",
    fontSize: 16,
    lineHeight: 22,
  },
  chip: {
    backgroundColor: slate,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: slate,
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: mint,
    borderRadius: 17,
    minHeight: 56,
  },
  dark: { color: ink, fontSize: 17, fontWeight: "700" },
});
