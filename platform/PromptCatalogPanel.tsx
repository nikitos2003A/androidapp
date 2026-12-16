import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { listPromptCards, type PromptCard } from "../promptCatalogClient";
import { NavigationModal } from "./NavigationSurface";

type Props = { visible: boolean; token: () => Promise<string>; close: () => void; usePrompt: (prompt: string) => void };
const mint = "#89f3ce", ink = "#091318", muted = "#adc0c5";
export default function PromptCatalogPanel({ visible, token, close, usePrompt }: Props) {
  const [cards, setCards] = useState<PromptCard[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const lastAttempt = useRef<string | undefined>(undefined);
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const load = useCallback(async (next?: string) => {
    if (request.current) return;
    const task = new AbortController();
    request.current = task;
    lastAttempt.current = next;
    setBusy(true);
    setError("");
    try {
      const page = await listPromptCards(() => tokenRef.current(), next, task.signal);
      if (request.current !== task || task.signal.aborted) return;
      setCards(previous => [...new Map([...(next ? previous : []), ...page.cards].map(card => [card.id, card])).values()]);
      setCursor(page.nextCursor === next ? undefined : page.nextCursor);
    } catch (e) {
      if (request.current === task && !task.signal.aborted)
        setError(e instanceof Error ? e.message : "Не удалось загрузить промпты.");
    } finally {
      if (request.current === task) { request.current = null; setBusy(false); }
    }
  }, []);
  useEffect(() => {
    if (!visible) return;
    setCards([]);
    setCursor(undefined);
    void load();
    return () => { request.current?.abort(); request.current = null; };
  }, [visible, load]);

  return <NavigationModal visible={visible} title="Галерея промптов" backLabel="Вернуться в студию" onBack={close} backTestID="prompt-catalog-back">
    <FlatList style={s.list} data={cards} keyExtractor={card => card.id} contentInsetAdjustmentBehavior="never"
      automaticallyAdjustContentInsets={false} contentContainerStyle={s.body}
      ListHeaderComponent={<Text style={s.note}>Примеры с фотографиями. Выбранный промпт подставится в описание и не запустит генерацию.</Text>}
      ListEmptyComponent={!busy && !error ? <Text style={s.note}>Здесь появятся промпты, опубликованные администратором.</Text> : null}
      renderItem={({item}) => <CatalogCard card={item} usePrompt={usePrompt} retryPhoto={() => void load()} />}
      ListFooterComponent={busy ? <ActivityIndicator color={mint} accessibilityLabel="Загрузка промптов" /> : error ?
        <View style={s.footer}><Text accessibilityRole="alert" style={s.note}>{error}</Text>
          <Button label="Повторить" onPress={() => void load(lastAttempt.current)} />
        </View> : cursor ? <Button label="Показать ещё" onPress={() => void load(cursor)} /> : null}
    />
  </NavigationModal>;
}
function CatalogCard({ card, usePrompt, retryPhoto }: { card: PromptCard; usePrompt: Props["usePrompt"]; retryPhoto: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [photoError, setPhotoError] = useState(false);
  useEffect(() => { setPhotoError(false); }, [card.imageUrl]);
  return <View style={s.card}>
    {!card.imageUrl || photoError ? <View style={s.photoUnavailable}>
      <Text style={s.note}>Фото недоступно</Text><Button label="Обновить фото" onPress={() => { setPhotoError(false); retryPhoto(); }} />
    </View> : <Image source={{ uri: card.imageUrl }} style={s.photo} resizeMode="contain" accessibilityLabel={"Фото для промпта «" + card.title + "»"} onError={() => setPhotoError(true)} />}
    <View style={s.details}>
      <Text style={s.title} accessibilityRole="header">{card.title}</Text>
      <Text style={s.text} numberOfLines={expanded ? undefined : 5} selectable={expanded}>{card.prompt}</Text>
      {(card.prompt.length > 130 || card.prompt.split("\n").length > 5) &&
        <Button label={expanded ? "Свернуть текст" : "Показать весь текст"} onPress={() => setExpanded(!expanded)} />}
      <Button primary label="Использовать промпт" onPress={() => usePrompt(card.prompt)} />
    </View>
  </View>;
}
function Button({ label, onPress, primary = false }: { label: string; onPress: () => void; primary?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({pressed}) => [s.button, primary && s.primary, pressed && s.pressed]}>
    <Text style={[s.buttonText, primary && s.primaryText]}>{label}</Text>
  </Pressable>;
}
const s = StyleSheet.create({
  list: { flex: 1 }, body: { width: "100%", maxWidth: 540, alignSelf: "center", padding: 18, gap: 14 },
  note: { color: muted, fontSize: 14, lineHeight: 20 },
  card: { backgroundColor: "#19292f", borderRadius: 16, overflow: "hidden" },
  photo: { width: "100%", aspectRatio: 1.6, backgroundColor: "#102026" },
  photoUnavailable: { minHeight: 82, justifyContent: "center", alignItems: "center", gap: 4, padding: 10, backgroundColor: "#102026" },
  details: { padding: 14, gap: 8 }, title: { color: "white", fontWeight: "700", fontSize: 17 },
  text: { color: "#eef3f1", fontSize: 15, lineHeight: 22 }, footer: { gap: 8 },
  button: { minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: "#365059", alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  primary: { backgroundColor: mint, borderColor: mint }, pressed: { opacity: 0.8 },
  buttonText: { color: mint, fontWeight: "600", textAlign: "center" }, primaryText: { color: ink },
});
