import { Alert, FlatList, Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { ArrowLeft, Trash2 } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GalleryItem } from "./galleryStore";

const ink = "#091318", mint = "#89f3ce", slate = "#19292f", muted = "#adc0c5";

export default function GalleryPanel({ visible, items, error, close, open, remove }: {
  visible: boolean; items: GalleryItem[]; error: string;
  close: () => void; open: (item: GalleryItem) => void; remove: (item: GalleryItem) => void;
}) {
  return <Modal visible={visible} animationType="slide" onRequestClose={close}>
    <SafeAreaView style={s.screen}>
      <FlatList
        data={items} keyExtractor={(item) => item.name} numColumns={2}
        initialNumToRender={8} maxToRenderPerBatch={8} windowSize={5}
        contentContainerStyle={s.body} columnWrapperStyle={s.columns}
        ListHeaderComponent={<View style={s.header}>
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Вернуться в студию" style={s.button}><ArrowLeft color={mint} size={22} /></Pressable>
          <Text style={s.title}>Галерея</Text>
          <Text style={s.note}>Результаты остаются на этом iPhone 48 часов, затем удаляются из галереи. Сохраните нужное заранее.</Text>
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        </View>}
        ListEmptyComponent={<Text style={s.note}>Пока ничего нет. Новые изображения появятся здесь после генерации или правки.</Text>}
        renderItem={({item}) => <View style={s.card}>
          <Pressable accessibilityRole="button" accessibilityLabel="Открыть изображение в редакторе" onPress={() => open(item)}>
            <Image source={{ uri: item.uri }} style={s.image} resizeMode="cover" />
          </Pressable>
          <View style={s.footer}>
            <Text style={s.note} numberOfLines={2}>
              {item.ratio} · до {new Date(item.expiresAt).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Удалить из галереи" style={s.button}
              onPress={() => Alert.alert("Удалить из галереи?", "Уже экспортированные файлы не затронутся.", [
                { text: "Отмена", style: "cancel" },
                { text: "Удалить", style: "destructive", onPress: () => remove(item) },
              ])}><Trash2 color={muted} size={18}/></Pressable>
          </View>
        </View>}
      />
    </SafeAreaView>
  </Modal>;
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ink },
  body: { width: "100%", maxWidth: 540, alignSelf: "center", paddingHorizontal: 18, paddingBottom: 24, gap: 12 },
  columns: { gap: 10 },
  header: { gap: 10, paddingBottom: 4 },
  title: { color: "white", fontWeight: "800", fontSize: 28 },
  note: { color: muted, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  error: { color: "#ffafa4" },
  card: { width: "48%", borderRadius: 13, overflow: "hidden", backgroundColor: slate },
  image: { width: "100%", aspectRatio: 1, backgroundColor: slate },
  footer: { flexDirection: "row", alignItems: "center", paddingLeft: 8, justifyContent: "space-between" },
  button: { minHeight: 44, minWidth: 44, alignSelf: "flex-start", alignItems: "center", justifyContent: "center" },
});
