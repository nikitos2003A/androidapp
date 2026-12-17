import { useRef, useState } from "react";
import {
  ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from "react-native";
import { isAvailableAsync } from "expo-sharing";
import { shareExport } from "./shareExport";
import { centered, exportRatios, frameCrop, moveFrame, type ExportRatio, type Focus } from "../framing";
import { iosImageSize, iosImageSizeLabel } from "../iosImageSize";
import type { ResultStudioProps } from "./ResultStudio";
import { createExports, makeEditReference } from "./studioImage.native";

const green = "#89f3ce", dark = "#091318", white = "#ffffff", muted = "#adc0c5";
const labels: Partial<Record<ExportRatio, string>> = { "9:16": "Reels / Stories", "4:5": "Пост", "1:1": "Квадрат" };

export default function ResultStudio({ image, original, ratio, busy, onEdit, onCancel, onClose, onPanning, onOperation }: ResultStudioProps) {
  const squareOnly = Platform.OS === "ios";
  const [selected, setActive] = useState<ExportRatio>(ratio);
  const active = squareOnly ? "1:1" : selected;
  const [frames, setFrames] = useState<Partial<Record<ExportRatio, Focus>>>({});
  const [guides, setGuides] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<ExportRatio[]>([]);
  const [instruction, setInstruction] = useState("");
  const [operation, setOperation] = useState<"edit" | "share">();
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const drag = useRef<{ x: number; y: number; focus: Focus } | null>(null);
  const shown = comparing && original ? original : image;
  const focus = frames[active] ?? centered;
  const area = frameCrop(shown.width, shown.height, active, focus);
  const frameWidth = Math.min(width, 420 * area.width / area.height);
  const scale = frameWidth / area.width;
  const roomX = shown.width - area.width, roomY = shown.height - area.height;
  const disabled = busy || !!operation;
  const setFocus = (value: Focus) => setFrames((prev) => ({ ...prev, [active]: value }));
  function stopPan() { drag.current = null; onPanning(false); }
  async function share(formats: ExportRatio[]) {
    if (busy || lock.current || formats.length === 0) return;
    lock.current = true; onOperation(true);
    setOperation("share"); setNotice("");
    try {
      if (!(await isAvailableAsync())) throw Error("Не удалось открыть меню сохранения.");
      const file = await createExports(shown, formats.map((r) => ({ ratio: r, focus: frames[r] ?? centered })), squareOnly ? iosImageSize : undefined);
      await shareExport(file, formats.length > 1
        ? { mimeType: "application/zip", UTI: "public.zip-archive" }
        : { mimeType: "image/jpeg", UTI: "public.jpeg" });
    } catch { setNotice("Не удалось экспортировать. Попробуйте ещё раз."); }
    finally { lock.current = false; onOperation(false); setOperation(undefined); }
  }
  async function edit() {
    const prompt = instruction.trim();
    if (!prompt || lock.current || busy) return;
    lock.current = true; onOperation(true);
    setOperation("edit"); setNotice("");
    try {
      const reference = await makeEditReference(shown);
      if (await onEdit(prompt, reference)) { setComparing(false); setInstruction(""); }
    } catch (e) { setNotice(e instanceof Error ? e.message : "Не удалось подготовить изображение."); }
    finally { lock.current = false; onOperation(false); setOperation(undefined); }
  }
  return <View style={s.root}>
    <Text style={s.title}>1. Подогнать кадр</Text>
    {!squareOnly && <View style={s.row}>{exportRatios.map((r) =>
      <Button key={r} text={labels[r] ? r + " · " + labels[r] : r} selected={r === active} disabled={disabled} onPress={() => setActive(r)} />
    )}</View>}
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {scale > 0 && <View style={[s.frame, { width: frameWidth, height: area.height * scale }]}
        accessibilityLabel={"Кадр " + active}
        onStartShouldSetResponder={() => !disabled && (!!roomX || !!roomY)}
        onResponderGrant={(e) => { drag.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, focus }; onPanning(true); }}
        onResponderMove={(e) => {
          if (!drag.current) return;
          const { pageX, pageY } = e.nativeEvent;
          setFocus(moveFrame(drag.current.focus, pageX - drag.current.x, pageY - drag.current.y, scale, roomX, roomY));
        }}
        onResponderRelease={stopPan} onResponderTerminate={stopPan}>
        <Image source={{ uri: shown.uri }} resizeMode="stretch" style={{ position: "absolute",
          width: shown.width * scale, height: shown.height * scale, left: -area.originX * scale, top: -area.originY * scale }} />
        {guides && <View pointerEvents="none" style={[
          s.guide, active === "9:16" ? { top: "11%", bottom: "23%", left: "7%", right: "16%" }
            : { top: "7%", bottom: "7%", left: "7%", right: "7%" },
        ]} />}
      </View>}
    </View>
    <Text style={s.hint}>{roomX || roomY ? "Перетащите изображение внутри рамки. " : "Изображение уже совпадает с форматом. "}Направляющие показывают примерные безопасные зоны и не попадут в файл.</Text>
    <View style={s.row}>
      <Button text="Безопасные зоны" selected={guides} disabled={disabled} onPress={() => setGuides(!guides)} />
      {(roomX > 0 || roomY > 0) && <Button text="По центру" disabled={disabled} onPress={() => setFocus(centered)} />}
      {roomX > 0 && <>
        <Button text="←" label="Сдвинуть изображение влево" disabled={disabled} onPress={() => setFocus({ ...focus, x: Math.min(1, focus.x + 0.1) })} />
        <Button text="→" label="Сдвинуть изображение вправо" disabled={disabled} onPress={() => setFocus({ ...focus, x: Math.max(0, focus.x - 0.1) })} />
      </>}
      {roomY > 0 && <>
        <Button text="↑" label="Сдвинуть изображение вверх" disabled={disabled} onPress={() => setFocus({ ...focus, y: Math.min(1, focus.y + 0.1) })} />
        <Button text="↓" label="Сдвинуть изображение вниз" disabled={disabled} onPress={() => setFocus({ ...focus, y: Math.max(0, focus.y - 0.1) })} />
      </>}
    </View>
    <Text style={s.title}>2. Изменить только…</Text>
    {original && <View style={s.row}>
      <Button text="Исходник" selected={comparing} disabled={disabled} onPress={() => setComparing(true)} />
      <Button text="После правки" selected={!comparing} disabled={disabled} onPress={() => setComparing(false)} />
    </View>}
    <TextInput value={instruction} onChangeText={setInstruction} maxLength={1000} editable={!disabled}
      style={s.input} accessibilityLabel="Что изменить в изображении?" placeholder="Например, убери текст на заднем плане"
      placeholderTextColor="#adc0c5" multiline />
    <Text style={s.hint}>Изображение и описание отправятся в Nyxos. Правка расходует одну генерацию; исходник останется для сравнения.</Text>
    <Button text={operation === "edit" ? "Вносим правку…" : "Применить правку"} primary
      disabled={disabled || !instruction.trim()} onPress={() => void edit()} />
    {busy && operation === "edit" && <Button text="Прекратить ожидание" onPress={onCancel} />}
    {squareOnly ? <>
      <Text style={s.title}>3. Сохранить изображение</Text>
      <Button text={"Сохранить JPEG · " + iosImageSizeLabel} primary disabled={disabled} onPress={() => void share(["1:1"])} />
    </> : <>
    <Text style={s.title}>3. Сохранить форматы</Text>
    <Text style={s.hint}>Выберите несколько форматов для ZIP или сохраните текущий кадр как JPEG. Экспорт не расходует генерации.</Text>
    <View style={s.row}>{exportRatios.map((r) => <Button key={r} text={r} selected={picked.includes(r)} disabled={disabled}
      onPress={() => setPicked((previous) => previous.includes(r) ? previous.filter((item) => item !== r) : [...previous, r])} />)}</View>
    <Button text={picked.length > 1 ? "Поделиться ZIP (" + picked.length + ")" : "Сохранить JPEG " + (picked[0] ?? active)}
      primary disabled={disabled} onPress={() => void share(picked.length ? picked : [active])} />
    </>}
    {operation === "share" && <ActivityIndicator color={green} />}
    {!!notice && <Text accessibilityRole="alert" style={s.notice}>{notice}</Text>}
    <Button text="Вернуться к описанию" disabled={disabled} onPress={onClose} />
  </View>;
}

function Button({ text, label, onPress, disabled, selected, primary }: {
  text: string; label?: string; onPress: () => void; disabled?: boolean; selected?: boolean; primary?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled, ...(selected !== undefined ? { selected } : {}) }}
    disabled={disabled} onPress={onPress}
    style={[s.button, selected && s.selected, primary && s.primary, disabled && s.disabled]}>
    <Text style={[s.buttonText, primary && { color: dark }]}>{text}</Text>
  </Pressable>;
}

const s = StyleSheet.create({
  root: { gap: 12 }, row: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  title: { color: white, fontSize: 18, fontWeight: "700", marginTop: 6 },
  hint: { color: muted, fontSize: 13, lineHeight: 19 },
  frame: { position: "relative", overflow: "hidden", backgroundColor: "#19292f", alignSelf: "center", borderRadius: 12 },
  guide: { position: "absolute", borderWidth: 2, borderColor: green, borderStyle: "dashed", backgroundColor: "#09131827" },
  button: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: "#19292f", borderWidth: 1, borderColor: "#19292f" },
  selected: { backgroundColor: "#21463f", borderColor: green },
  primary: { backgroundColor: green }, disabled: { opacity: 0.55 },
  buttonText: { color: white, fontWeight: "600", textAlign: "center" },
  input: { color: white, minHeight: 75, backgroundColor: "#19292f", borderRadius: 14, padding: 12, textAlignVertical: "top" },
  notice: { color: "#ffafa4" },
});
