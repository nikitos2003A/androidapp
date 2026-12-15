import { useState } from "react";
import { requireNativeModule } from "expo-modules-core";
import { shareAsync } from "expo-sharing";
import { Directory, File, Paths } from "expo-file-system";
import {
  Text,
  View,
  ScrollView,
  Pressable,
  StyleSheet,
  Image,
  Modal,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Heart,
  History,
  Share2,
  Trash2,
  X,
  Film,
  Play,
  LayoutGrid,
  Camera,
  Flower2,
  Mountain,
  Orbit,
  Sunset,
  Wind,
} from "lucide-react-native";
import type { Ratio } from "../client";
import type { LibraryProps, Preset } from "./library";
type Item = {
  name: string;
  prompt: string;
  created: number;
  favorite: boolean;
  ratio?: Ratio;
};
const ink = "#091318",
  mint = "#89f3ce",
  slate = "#19292f";
function folder(owner: string) {
  if (!owner || !/^[a-zA-Z0-9-]+$/.test(owner)) throw Error("Нет аккаунта");
  const dir = new Directory(Paths.document, "luma", owner);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}
function metadata(dir: Directory, item: Item) {
  return new File(dir, item.name + ".json");
}
function save(dir: Directory, item: Item) {
  metadata(dir, item).write(JSON.stringify(item));
}
export async function archive(
  owner: string,
  source: string,
  prompt: string,
  ratio?: Ratio,
) {
  const dir = folder(owner);
  const created = Date.now();
  const name = "luma-" + created + (ratio ? ".png" : ".mp4");
  const file = new File(dir, name);
  if (ratio) {
    const temp = new File(Paths.cache, "source-" + created + ".img");
    try {
      if (source.startsWith("https://"))
        await File.downloadFileAsync(source, temp);
      else temp.write(source.split(",")[1], { encoding: "base64" });
      const fitted = await requireNativeModule<{
        fit: (url: string, ratio: string) => Promise<string>;
      }>("LumaVideo").fit(temp.uri, ratio);
      new File(fitted).move(file);
    } finally {
      if (temp.exists) temp.delete();
    }
  } else new File(source).copy(file);
  try {
    save(dir, { name, prompt, created, favorite: false, ratio });
  } catch (e) {
    if (file.exists) file.delete();
    throw e;
  }
  return file.uri;
}
const presets: Preset[] = [
  {
    name: "Студийный портрет",
    ratio: "2:3",
    prompt:
      "Портрет взрослой женщины в тёмном жакете у окна. Мягкий боковой свет, тёплый фон, плёночная фактура, объектив 85 мм.",
  },
  {
    name: "Витрина",
    ratio: "1:1",
    prompt:
      "Флакон духов из матового стекла на каменном пьедестале, веточка жасмина, блики рассвета, предметная фотография.",
  },
  {
    name: "Дикие горы",
    ratio: "16:9",
    prompt:
      "Панорама гор после дождя, облака ниже вершин, косые лучи света, хвойный лес на переднем плане, кинематографичный кадр.",
  },
  {
    name: "Вечер в Киото",
    ratio: "9:16",
    prompt:
      "Узкая улица Киото после дождя, огни фонарей в лужах, акварель и тушь на рисовой бумаге.",
  },
  {
    name: "Ретрофутуризм",
    ratio: "3:2",
    prompt:
      "Обсерватория на краю кратера, вдали восходят два солнца. Ретрофутуристический постер, крупные геометрические формы, без надписей.",
  },
  {
    name: "Орбита",
    video: true,
    ratio: "9:16",
    prompt:
      "Спутник облетает бирюзовую планету, на фоне медленно движутся звёзды и кометы. Чистая геометрия, тёмно-синяя палитра.",
  },
  {
    name: "Под парусом",
    video: true,
    ratio: "9:16",
    prompt:
      "Красный парусник плывёт по волнам на закате. На горизонте горы, в небе облака и птицы. Стиль бумажной аппликации.",
  },
  {
    name: "Ветер в саду",
    video: true,
    ratio: "9:16",
    prompt:
      "Ветер подхватывает золотые листья, кружит их между стволами деревьев и опускает на дорожку. Осенние оттенки и мягкий свет.",
  },
  {
    name: "Воздушные шары",
    video: true,
    ratio: "9:16",
    prompt:
      "Три воздушных шара поднимаются из долины, облака расходятся и открывают утреннее солнце. Пастельная графика.",
  },
];
export function Gallery({
  video,
  busy,
  apply,
}: {
  video: boolean;
  busy: boolean;
  apply: (item: Preset) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        disabled={busy}
        style={styles.tool}
        onPress={() => setOpen(true)}
      >
        <LayoutGrid size={18} color={mint} />
        <Text style={styles.accent}>Шаблоны</Text>
      </Pressable>
      <Modal visible={open} onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={styles.screen}>
          <ScrollView contentContainerStyle={styles.body}>
            <View style={styles.row}>
              <Text style={styles.title}>Шаблоны</Text>
              <Pressable
                accessibilityLabel="Закрыть"
                onPress={() => setOpen(false)}
              >
                <X color={mint} />
              </Pressable>
            </View>
            <Text style={styles.hint}>
              {video ? "Анимация по тексту" : "Изображение по тексту"} ·
              выберите сюжет и измените описание
            </Text>
            {presets
              .filter((item) => !!item.video === video)
              .map((item, i) => {
                const Icon = (
                  video
                    ? [Orbit, Sunset, Wind, Sunset]
                    : [Camera, Flower2, Mountain, Sunset, Orbit]
                )[i];
                return (
                  <Pressable
                    key={item.name}
                    style={[
                      styles.card,
                      {
                        backgroundColor: [
                          "#143637",
                          "#362839",
                          "#242e48",
                          "#392d27",
                          "#182f3a",
                        ][i],
                      },
                    ]}
                    onPress={() => {
                      apply(item);
                      setOpen(false);
                    }}
                  >
                    <View style={styles.row}>
                      <Icon color={mint} />
                      <Text style={styles.label}>{item.name}</Text>
                      <Text style={styles.accent}>{item.ratio}</Text>
                    </View>
                    <Text style={styles.hint}>{item.prompt}</Text>
                  </Pressable>
                );
              })}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
export default function Library({ owner, busy }: LibraryProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [stars, setStars] = useState(false);
  const [current, select] = useState<Item>();
  const path = (item: Item) => new File(folder(owner), item.name);
  function show() {
    try {
      const files = folder(owner)
        .list()
        .filter((f) => f instanceof File && f.name.endsWith(".json"));
      const list: Item[] = [];
      for (const f of files) {
        try {
          const item = JSON.parse((f as File).textSync());
          if (/^luma-\d+\.(mp4|png)$/.test(item.name) && path(item).exists)
            list.push(item);
        } catch {}
      }
      setItems(list.sort((a, b) => b.created - a.created));
      setOpen(true);
      select(undefined);
      setStars(false);
    } catch {
      Alert.alert("Не удалось открыть историю");
    }
  }
  function toggle(item: Item) {
    const updated = { ...item, favorite: !item.favorite };
    try {
      save(folder(owner), updated);
      setItems((old) => old.map((x) => (x.name === item.name ? updated : x)));
      if (current) select(updated);
    } catch {
      Alert.alert("Не удалось обновить избранное");
    }
  }
  function remove(item: Item) {
    Alert.alert("Удалить из истории?", "Файл будет удалён с устройства.", [
      { text: "Отмена" },
      {
        text: "Удалить",
        style: "destructive",
        onPress: () => {
          try {
            path(item).delete();
            metadata(folder(owner), item).delete();
            setItems((old) => old.filter((x) => x.name !== item.name));
            select(undefined);
          } catch {
            Alert.alert("Не удалось удалить файл");
          }
        },
      },
    ]);
  }
  const filtered = items.filter((x) => !stars || x.favorite);
  const heart = (item: Item) => (
    <Pressable
      accessibilityLabel={
        item.favorite ? "Убрать из избранного" : "В избранное"
      }
      hitSlop={10}
      onPress={() => toggle(item)}
    >
      <Heart color={mint} fill={item.favorite ? mint : "transparent"} />
    </Pressable>
  );
  return (
    <>
      <Pressable disabled={busy} style={styles.tool} onPress={show}>
        <History size={18} color={mint} />
        <Text style={styles.accent}>История</Text>
      </Pressable>
      <Modal visible={open} onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={styles.screen}>
          <ScrollView contentContainerStyle={styles.body}>
            <View style={styles.row}>
              <Text style={styles.title}>
                {current ? "Просмотр" : "История"}
              </Text>
              <Pressable
                accessibilityLabel="Закрыть"
                onPress={() => (current ? select(undefined) : setOpen(false))}
              >
                <X color={mint} />
              </Pressable>
            </View>
            {current ? (
              <>
                {current.ratio ? (
                  <Image
                    source={{ uri: path(current).uri }}
                    style={{ width: "100%", height: 400 }}
                    resizeMode="contain"
                  />
                ) : (
                  <Pressable
                    style={styles.tool}
                    onPress={() =>
                      requireNativeModule<{
                        preview: (uri: string) => Promise<void>;
                      }>("LumaVideo")
                        .preview(path(current).uri)
                        .catch(() => Alert.alert("Не удалось открыть видео"))
                    }
                  >
                    <Play color={mint} />
                    <Text style={styles.accent}>Смотреть видео</Text>
                  </Pressable>
                )}
                <Text style={styles.hint}>{current.prompt}</Text>
                <View style={styles.row}>
                  {heart(current)}
                  <Pressable
                    style={styles.tool}
                    onPress={() =>
                      shareAsync(path(current).uri).catch(() =>
                        Alert.alert("Не удалось отправить файл"),
                      )
                    }
                  >
                    <Share2 color={mint} size={19} />
                    <Text style={styles.accent}>Поделиться</Text>
                  </Pressable>
                  <Pressable
                    accessibilityLabel="Удалить"
                    onPress={() => remove(current)}
                  >
                    <Trash2 color="#ffaca7" />
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <View style={styles.row}>
                  {["Все", "Избранное"].map((t, i) => (
                    <Pressable
                      key={t}
                      style={[
                        styles.tool,
                        { flex: 1 },
                        stars === !!i && { backgroundColor: "#21463f" },
                      ]}
                      onPress={() => setStars(!!i)}
                    >
                      <Text style={styles.accent}>{t}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.hint}>
                  Только на этом устройстве · {filtered.length}
                </Text>
                {filtered.map((item) => (
                  <View key={item.name} style={[styles.card, styles.row]}>
                    <Pressable
                      style={[styles.row, { flex: 1 }]}
                      onPress={() => select(item)}
                    >
                      {item.ratio ? (
                        <Image
                          style={{ width: 64, height: 72, borderRadius: 10 }}
                          source={{ uri: path(item).uri }}
                        />
                      ) : (
                        <Film color={mint} size={38} />
                      )}
                      <View style={{ flex: 1, gap: 5 }}>
                        <Text numberOfLines={2} style={styles.label}>
                          {item.prompt}
                        </Text>
                        <Text style={styles.hint}>
                          {item.ratio || "Видео"} ·{" "}
                          {new Date(item.created).toLocaleDateString("ru-RU")}
                        </Text>
                      </View>
                    </Pressable>
                    {heart(item)}
                  </View>
                ))}
                {!filtered.length && (
                  <Text style={styles.hint}>
                    {stars
                      ? "Отметьте работы сердечком."
                      : "Новые изображения и видео появятся здесь."}
                  </Text>
                )}
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ink },
  body: {
    padding: 22,
    gap: 18,
    width: "100%",
    maxWidth: 550,
    alignSelf: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    justifyContent: "space-between",
  },
  card: { padding: 16, gap: 14, backgroundColor: slate, borderRadius: 18 },
  title: { fontSize: 25, fontWeight: "700", color: "white" },
  label: { color: "white", fontSize: 16, fontWeight: "600", flexShrink: 1 },
  hint: { fontSize: 14, color: "#c4d2d7", lineHeight: 20 },
  accent: { color: mint, fontWeight: "600" },
  tool: {
    backgroundColor: slate,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 13,
    minHeight: 42,
    borderRadius: 14,
  },
});
