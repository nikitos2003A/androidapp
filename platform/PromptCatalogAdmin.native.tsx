import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { createPromptCard } from "../promptCatalogClient";

async function preparePhoto(asset: ImagePicker.ImagePickerAsset) {
  const size = Math.max(asset.width, asset.height);
  if (!Number.isFinite(size) || size <= 0) throw new Error("Не удалось определить размер фотографии.");
  for (const [pixels, quality] of [[1280, 0.84], [1280, 0.67], [960, 0.59], [720, 0.52]]) {
    const context = ImageManipulator.manipulate(asset.uri);
    try {
      if (size > pixels) context.resize(asset.width >= asset.height ? { width: pixels } : { height: pixels });
      const ref = await context.renderAsync();
      try {
        if (Math.max(ref.width, ref.height) > 1280) continue;
        const output = await ref.saveAsync({ format: SaveFormat.JPEG, compress: quality, base64: true });
        try {
          if (output.base64 && output.base64.length <= 2_000_000) return output.base64;
        } finally { try { new File(output.uri).delete(); } catch {} }
      } finally { ref.release(); }
    } finally { context.release(); }
  }
  throw new Error("Не удалось уменьшить фото. Выберите другое изображение.");
}
export default function PromptCatalogAdmin({ token, onPublished }: {
  token: () => Promise<string>; onPublished?: () => void;
}) {
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState<"photo" | "publish" | null>(null);
  const [notice, setNotice] = useState("");
  const live = useRef(true);
  const locked = useRef(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; request.current?.abort(); };
  }, []);
  const ready = !!(title.trim() && prompt.trim() && photo);
  function finish() { locked.current = false; if (live.current) setBusy(null); }
  async function pick() {
    if (locked.current) return;
    locked.current = true; setBusy("photo"); setNotice(""); Keyboard.dismiss();
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], base64: false });
      if (!result.canceled && result.assets[0]) {
        const image = await preparePhoto(result.assets[0]);
        if (live.current) setPhoto(image);
      }
    } catch (e) {
      if (live.current) setNotice(e instanceof Error ? e.message : "Не удалось открыть фотографию.");
    } finally { finish(); }
  }
  async function publish() {
    if (!ready || locked.current) return;
    locked.current = true; setBusy("publish"); setNotice(""); Keyboard.dismiss();
    const controller = new AbortController();
    request.current = controller;
    try {
      await createPromptCard(token, { title: title.trim(), prompt: prompt.trim(), jpegBase64: photo }, controller.signal);
      if (!live.current || controller.signal.aborted) return;
      setTitle(""); setPrompt(""); setPhoto(""); setNotice("Карточка опубликована.");
      try { onPublished?.(); } catch {}
    } catch (e) {
      if (live.current && !controller.signal.aborted) setNotice(e instanceof Error ? e.message : "Не удалось опубликовать карточку.");
    } finally { request.current = null; finish(); }
  }
  return <View style={s.form}>
    <Text accessibilityRole="header" style={s.label}>Новая карточка</Text>
    <Text style={s.hint}>Фото и промпт увидят пользователи каталога. Публикуйте только изображения, которыми можно делиться.</Text>
    <Text style={s.label}>Название</Text>
    <TextInput value={title} onChangeText={setTitle} editable={!busy} maxLength={80}
      accessibilityLabel="Название карточки" placeholder="Например, Лес на рассвете" placeholderTextColor="#adc0c5" style={s.field} />
    <Text style={s.label}>Текст промпта</Text>
    <TextInput value={prompt} onChangeText={setPrompt} editable={!busy} maxLength={2000}
      accessibilityLabel="Текст промпта" placeholder="Описание для генерации" placeholderTextColor="#adc0c5" multiline style={[s.field, s.prompt]} />
    <Text style={s.hint}>{prompt.length} / 2000</Text>
    {!!photo && <Image source={{ uri: "data:image/jpeg;base64," + photo }} resizeMode="contain" style={s.preview}
      accessible accessibilityLabel="Предпросмотр фотографии карточки" />}
    <Pressable onPress={() => void pick()} accessibilityRole="button" disabled={!!busy}
      style={[s.button, s.secondary, busy && s.disabled]}>
      <Text style={s.label}>{busy === "photo" ? "Готовим фото…" : photo ? "Заменить фото" : "Выбрать фото"}</Text>
    </Pressable>
    {!!photo && <Pressable onPress={() => { setPhoto(""); setNotice(""); }} accessibilityRole="button" disabled={!!busy}
      style={[s.button, s.secondary, busy && s.disabled]}><Text style={s.label}>Убрать фото</Text></Pressable>}
    <Pressable onPress={() => void publish()} accessibilityRole="button" disabled={!ready || !!busy}
      style={[s.button, s.primary, (!ready || !!busy) && s.disabled]}>
      {busy === "publish" && <ActivityIndicator color="#091318" />}
      <Text style={s.primaryText}>Опубликовать карточку</Text>
    </Pressable>
    {!!notice && <Text accessibilityRole="alert" style={s.hint}>{notice}</Text>}
  </View>;
}
const s = StyleSheet.create({
  form: { gap: 10, paddingBottom: 14 }, label: { color: "white", fontWeight: "600", fontSize: 16 },
  hint: { color: "#adc0c5", fontSize: 14, lineHeight: 20 },
  field: { minHeight: 48, borderRadius: 12, padding: 12, color: "white", backgroundColor: "#19292f", fontSize: 16 },
  prompt: { minHeight: 112, textAlignVertical: "top" },
  preview: { width: "100%", height: 190, borderRadius: 12, backgroundColor: "#19292f" },
  button: { minHeight: 48, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12,
    alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 },
  secondary: { backgroundColor: "#19292f" }, primary: { backgroundColor: "#89f3ce" },
  primaryText: { color: "#091318", fontWeight: "700", fontSize: 16 }, disabled: { opacity: 0.55 },
});
