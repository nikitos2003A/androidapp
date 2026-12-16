import { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  Image,
  Pressable,
  StyleSheet,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  BackHandler,
  Keyboard,
  ActivityIndicator,
  Alert,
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
  BookOpen,
  Share2,
  Video,
} from "lucide-react-native";
import * as Picker from "expo-image-picker";
import ResultStudio from "../platform/ResultStudio";
import VideoStudio from "../platform/VideoStudio";
import GalleryPanel from "../platform/GalleryPanel";
import PromptCatalogPanel from "../platform/PromptCatalogPanel";
import { ScreenBackHeader } from "../platform/NavigationSurface";
import { listGallery, removeFromGallery, saveToGallery, useGalleryLifetime, watchGallery, type GalleryItem } from "../platform/galleryStore";
import { activeGalleryRecord } from "../galleryRetention";
import { composeStylePrompt, styleGroups, stylePresets, type StyleId } from "../lumaStyles";
import { discardStudioImage, loadStudioImage, type StudioImage } from "../platform/studioImage";
import { imageData, generate, ratios, type Ratio, type Mode } from "../client";
import { exportImage, keyboardBehavior, insets } from "../platform/device";

const mint = "#89f3ce",
  ink = "#091318",
  slate = "#19292f",
  muted = "#adc0c5";
const sample =
  "Красный парусник на бирюзовом озере под тонким месяцем. Вдали снежные вершины. Японская гравюра на фактурной бумаге.";
import Access from "../platform/access";
import type { MemberAccess } from "../platform/accessTypes";
export default function Home() {
  useGalleryLifetime();
  return <Access>{(access) => <Studio key={access?.accountId ?? "local"} access={access} />}</Access>;
}
function Studio({ access }: { access?: MemberAccess }) {
  const [mode, setMode] = useState<Mode>("text");
  const [ratio, setRatio] = useState<Ratio>("1:1");
  const edit = mode === "reference";
  const [draft, setDraft] = useState({ text: "", reference: "" });
  const prompt = draft[mode];
  const change = (value: string) =>
    setDraft((prev) => ({ ...prev, [mode]: value }));
  const [source, setSource] = useState<ReturnType<typeof imageData>>();
  const [example, setExample] = useState<ReturnType<typeof imageData>>();
  const [style, setStyle] = useState<StyleId>("auto");
  const [styleGroup, setStyleGroup] = useState(1);
  const groupOptions = styleGroups[styleGroup].styles;
  const selectedStyle = stylePresets.find((item) => item.id === style);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [promptCatalogOpen, setPromptCatalogOpen] = useState(false);
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [galleryError, setGalleryError] = useState("");
  const [opened, setOpened] = useState<GalleryItem>();
  const owner = access?.accountId;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [frameImage, setFrameImage] = useState<StudioImage>();
  const [baseline, setBaseline] = useState<StudioImage>();
  const [resultRatio, setResultRatio] = useState<Ratio>("1:1");
  const [panning, setPanning] = useState(false);
  const [editorBusy, setEditorBusy] = useState(false);
  const editorLock = useRef(false);
  function editorOperation(active: boolean) { editorLock.current = active; setEditorBusy(active); }
  const sessionFiles = useRef(new Set<StudioImage>());
  const alive = useRef(true);
  const request = useRef<AbortController | null>(null);
  const scroll = useRef<ScrollView>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      request.current?.abort();
      for (const file of sessionFiles.current) discardStudioImage(file);
      sessionFiles.current.clear();
    };
  }, []);
  const clearFrames = () => {
    for (const file of sessionFiles.current) discardStudioImage(file);
    sessionFiles.current.clear();
    setResult(""); setFrameImage(undefined); setBaseline(undefined); setError(""); setPanning(false); setOpened(undefined); editorOperation(false);
  };
  function backToDescription() {
    if (request.current || editorLock.current) return;
    Keyboard.dismiss();
    clearFrames();
  }
  const showingResult = !!(frameImage || result);
  useEffect(() => {
    if (Platform.OS !== "android" || !showingResult) return;
    // Native modals handle their own Back press via onRequestClose. While an
    // operation is locked, consume Back without closing the studio or the app.
    const handler = BackHandler.addEventListener("hardwareBackPress", () => {
      backToDescription();
      return true;
    });
    return () => handler.remove();
  }, [showingResult]);
  useEffect(() => {
    if (!owner || (!galleryOpen && !opened)) return;
    function update() {
      if (opened && !activeGalleryRecord(opened, Date.now())) {
        request.current?.abort();
        clearFrames();
        setError("Срок хранения изображения в галерее истёк.");
      }
      if (!galleryOpen || !owner) return;
      try { setGalleryItems(listGallery(owner)); }
      catch { setGalleryItems([]); setGalleryError("Не удалось прочитать галерею."); }
    }
    const stop = watchGallery(update);
    update();
    return stop;
  }, [owner, galleryOpen, opened]);
  function saveResult(image: StudioImage, format: Ratio) {
    if (!owner) return;
    try { saveToGallery(owner, image, format); }
    catch { setError("Не удалось сохранить в галерею. Результат можно экспортировать."); }
  }
  function openGalleryImage(item: GalleryItem) {
    if (busy || !owner) return;
    try {
      const current = listGallery(owner).find((file) => file.name === item.name);
      if (!current) { setGalleryItems(listGallery(owner)); setGalleryError("Изображение уже удалено или истёк срок хранения."); return; }
      clearFrames();
      setOpened(current);
      setResultRatio(current.ratio);
      setFrameImage({ uri: current.uri, width: current.width, height: current.height });
      setGalleryOpen(false);
      scroll.current?.scrollTo({ y: 0 });
    } catch { setGalleryError("Не удалось открыть изображение."); }
  }
  function useCatalogPrompt(value: string) {
    const apply = () => {
      setMode("text");
      setDraft((previous) => ({ ...previous, text: value }));
      setStyle("auto");
      setError("");
      setPromptCatalogOpen(false);
    };
    if (draft.text.trim() && draft.text.trim() !== value.trim()) {
      Alert.alert("Заменить описание?", "Текущий текст будет заменён выбранным промптом.", [
        { text: "Отмена", style: "cancel" }, { text: "Заменить", onPress: apply },
      ]);
    } else apply();
  }
  function deleteGalleryImage(item: GalleryItem) {
    if (!owner) return;
    try {
      if (opened?.name === item.name) clearFrames();
      setGalleryError("");
      removeFromGallery(owner, item.name);
    } catch { setGalleryError("Не удалось удалить изображение."); }
  }
  async function holdImage(uri: string, task: AbortController) {
    const image = await loadStudioImage(uri);
    if (!alive.current || task.signal.aborted) {
      discardStudioImage(image);
      return;
    }
    sessionFiles.current.add(image);
    return image;
  }
  async function editResult(instruction: string, reference: string) {
    if (!access || !frameImage || request.current) return false;
    Keyboard.dismiss();
    const task = new AbortController();
    request.current = task;
    setBusy(true); setError("");
    try {
      const token = await access.token();
      const uri = await generate("reference",
        "Внеси только эту правку: " + instruction + "\nСохрани остальное без изменений: композицию, детали, стиль и цвета, если правка не требует обратного.",
        reference, task.signal, undefined, token, resultRatio);
      const next = await holdImage(uri, task);
      if (!next) return false;
      if (!baseline) setBaseline(frameImage);
      else if (sessionFiles.current.delete(frameImage)) discardStudioImage(frameImage);
      setFrameImage(next);
      saveResult(next, resultRatio);
      scroll.current?.scrollTo({ y: 0 });
      return true;
    } catch (e) {
      if (alive.current && !task.signal.aborted) setError(e instanceof Error ? e.message : "Не удалось изменить изображение.");
      return false;
    } finally {
      try { if (alive.current) await access.refresh(); } catch {}
      request.current = null;
      if (alive.current) setBusy(false);
    }
  }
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
        composeStylePrompt(prompt, style),
        source?.data,
        task.signal,
        example?.data,
        access ? await access.token() : undefined,
        ratio,
      );
      if (!task.signal.aborted && alive.current) {
        if (access) {
          try {
            const local = await holdImage(uri, task);
            if (local) { setResultRatio(ratio); setFrameImage(local); saveResult(local, ratio); }
          } catch {
            if (!task.signal.aborted && alive.current) {
              setResult(uri);
              setError("Редактор не смог открыть файл. Доступен оригинал.");
            }
          }
        } else setResult(uri);
        scroll.current?.scrollTo({ y: 0 });
      }
    } catch (e) {
      if (!task.signal.aborted && alive.current)
        setError(e instanceof Error ? e.message : "Ошибка генерации");
    } finally {
      try { if (access && alive.current) await access.refresh(); } catch {}
      request.current = null;
      if (alive.current) setBusy(false);
    }
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: ink }}>
      {showingResult && <ScreenBackHeader title="Результат" backLabel="Вернуться к описанию"
        onBack={backToDescription} disabled={busy || editorBusy} testID="result-back" />}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={keyboardBehavior}>
        <ScrollView
          ref={scroll}
          scrollEnabled={!panning}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          contentContainerStyle={[s.body, insets]}
        >
          <View style={s.row}>
            <View style={s.logo}>
              <Sparkles size={22} color={ink} />
            </View>
            <Text style={[s.brand, { flex: 1 }]}>Luma</Text>
            {owner && <Pressable style={[s.chip, { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7 }]}
              accessibilityRole="button" disabled={busy || editorBusy} onPress={() => { Keyboard.dismiss(); setGalleryError(""); setGalleryOpen(true); }}>
              <Picture size={18} color={mint} /><Text style={s.small}>Галерея</Text>
            </Pressable>}
          </View>
          {access?.controls(busy || editorBusy)}
          {access && !frameImage && !result && <Pressable style={[s.action, { backgroundColor: slate }]}
            accessibilityRole="button" disabled={busy} testID="prompt-catalog-open"
            onPress={() => { Keyboard.dismiss(); setPromptCatalogOpen(true); }}>
            <BookOpen size={20} color={mint} /><Text style={s.label}>Галерея промптов</Text>
          </Pressable>}
          {Platform.OS === "android" && access && owner && !showingResult && <Pressable style={[s.action, { backgroundColor: slate }]}
            accessibilityRole="button" disabled={busy} testID="video-open"
            onPress={() => { Keyboard.dismiss(); setVideoOpen(true); }}>
            <Video size={20} color={mint} /><Text style={s.label}>Создание видео</Text>
          </Pressable>}
          {frameImage ? (
            <ResultStudio key={opened?.name ?? "live"} image={frameImage} original={baseline} ratio={resultRatio} busy={busy}
              onEdit={editResult} onCancel={() => request.current?.abort()} onClose={backToDescription} onOperation={editorOperation} onPanning={setPanning} />
          ) : result ? (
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
                    Изменим первое фото по образцу второго. Можно использовать
                    только исходник и описание.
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
                  <Text style={s.label}>Соотношение сторон</Text>
                  <View style={[s.row, { flexWrap: "wrap", gap: 6 }]}>
                    {ratios.map((r) => {
                      const [x, y] = r.split(":").map(Number);
                      const color = r === ratio ? mint : muted;
                      return (
                        <Pressable
                          key={r}
                          accessibilityRole="button"
                          accessibilityState={{ selected: r === ratio }}
                          disabled={busy}
                          style={[
                            s.chip,
                            {
                              alignItems: "center",
                              flexGrow: 1,
                              gap: 6,
                              paddingHorizontal: 6,
                              borderRadius: 13,
                              minWidth: 48,
                            },
                            r === ratio && s.selected,
                          ]}
                          onPress={() => setRatio(r)}
                        >
                          <View
                            style={{ height: 24, justifyContent: "center" }}
                          >
                            <View
                              style={{
                                width: (22 * x) / Math.max(x, y),
                                height: (22 * y) / Math.max(x, y),
                                borderWidth: 1.5,
                                borderColor: color,
                                borderRadius: 3,
                              }}
                            />
                          </View>
                          <Text style={{ color, fontWeight: "600" }}>{r}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={s.hint}>
                    Для точного формата края снимка могут быть обрезаны.
                  </Text>
                </View>
              )}
              <View style={{ gap: 10 }}>
                <Text style={s.label}>Стиль · {selectedStyle?.label ?? "Авто"}</Text>
                <View style={[s.row, { flexWrap: "wrap", gap: 6 }]}>
                  {styleGroups.slice(1).map((group, i) => <Pressable key={group.label}
                    accessibilityRole="tab" accessibilityState={{ selected: i + 1 === styleGroup }}
                    disabled={busy} style={[s.chip, s.tap, i + 1 === styleGroup && s.selected]}
                    onPress={() => setStyleGroup(i + 1)}>
                    <Text style={{ color: i + 1 === styleGroup ? mint : muted }}>{group.label}</Text>
                  </Pressable>)}
                </View>
                <View style={[s.row, { flexWrap: "wrap", gap: 6 }]}>
                  {[styleGroups[0].styles[0], ...groupOptions].map((item) => (
                    <Pressable disabled={busy} key={item.id} accessibilityRole="button"
                      accessibilityState={{ selected: style === item.id }}
                      style={[s.chip, s.tap, item.id === style && s.selected]} onPress={() => setStyle(item.id)}>
                      <Text style={{ color: item.id === style ? mint : muted }}>{item.label}</Text>
                    </Pressable>
                  ))}
                </View>
                {!!selectedStyle?.hint && <Text style={s.hint}>{selectedStyle.hint}</Text>}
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
                      ? "Одна генерация — одна единица квоты."
                      : "Общий лимит для всех — 5 попыток в сутки."}
                </Text>
              )}
            </>
          )}
          {!!error && (
            <Text
              accessibilityRole="alert"
              style={{ color: "#ffafa4", textAlign: "center" }}
            >
              {error}
            </Text>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      {Platform.OS === "android" && access && owner && videoOpen && <VideoStudio token={access.token} accountId={owner} close={() => setVideoOpen(false)} />}
      {owner && <GalleryPanel visible={galleryOpen} items={galleryItems} error={galleryError}
        close={() => setGalleryOpen(false)} open={openGalleryImage} remove={deleteGalleryImage} />}
      {access && promptCatalogOpen && <PromptCatalogPanel visible token={access.token}
        close={() => setPromptCatalogOpen(false)} usePrompt={useCatalogPrompt} />}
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
  tap: { minHeight: 44, justifyContent: "center" },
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
