import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEvent } from "expo";
import { CacheDirectory, exportVideo } from "./videoExport.android";
import { NavigationModal } from "./NavigationSurface";
import { callVideo, VIDEO_SECONDS, type VideoJob } from "../videoStudioClient";

type Props = { token: () => Promise<string>; accountId: string; close: () => void };
function Preview({ url, auth }: { url: string; auth?: string }) {
  const player = useVideoPlayer({ uri: url, contentType: "progressive", ...(auth ? { headers: { Authorization: "Bearer " + auth } } : {}) });
  const { status, error } = useEvent(player, "statusChange", { status: player.status });
  return <>
    <VideoView style={s.preview} player={player} nativeControls allowsFullscreen contentFit="contain" />
    {status === "error" && error && <Text style={s.error}>Не удалось открыть видео. Попробуйте сохранить MP4.</Text>}
  </>;
}

export default function VideoStudio({ token, accountId, close }: Props) {
  const [prompt, setPrompt] = useState("");
  const [previewToken, setPreviewToken] = useState<{ id: string; value: string }>();
  const [job, setJob] = useState<VideoJob>();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");
  const [foreground, setForeground] = useState(AppState.currentState !== "background");
  const [retry, setRetry] = useState(0);
  const submitLock = useRef(false);
  const live = useRef<AbortController | null>(null);
  const active = job?.status === "queued" || job?.status === "in_progress";
  useEffect(() => {
    const controller = new AbortController();
    live.current = controller;
    const subscription = AppState.addEventListener("change", (state) => setForeground(state === "active"));
    CacheDirectory.sweep();
    return () => { controller.abort(); subscription.remove(); };
  }, [accountId]);
  useEffect(() => {
    if (!foreground || (ready && !active) || busy) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const controller = new AbortController();
    async function check() {
      try {
        const response = await callVideo(token, { action: "status" }, controller.signal);
        if (stopped) return;
        setReady(true); setJob(response); setError("");
        if (response?.status === "queued" || response?.status === "in_progress") timer = setTimeout(check, 8000);
      } catch (e) {
        if (stopped) return;
        setError(e instanceof Error ? e.message : "Не удалось проверить статус.");
        if (active) timer = setTimeout(check, 20000);
      }
    }
    void check();
    return () => { stopped = true; controller.abort(); clearTimeout(timer); };
  }, [active, ready, foreground, token, retry, busy]);
  useEffect(() => {
    if (!job?.protected || job.status !== "completed" || !foreground) return;
    let stopped = false;
    const id = job.id;
    void token().then(
      (value) => { if (!stopped) setPreviewToken({ id, value }); },
      () => { if (!stopped) setError("Не удалось открыть видео. Войдите в Luma заново."); }
    );
    return () => { stopped = true; };
  }, [job?.id, job?.protected, job?.status, foreground, token]);
  async function submit() {
    if (submitLock.current || active || !ready || !prompt.trim()) return;
    const controller = live.current;
    if (!controller || controller.signal.aborted) return;
    submitLock.current = true;
    Keyboard.dismiss();
    setBusy(true); setError("");
    try {
      const result = await callVideo(token, { action: "start", prompt: prompt.trim(), seconds: VIDEO_SECONDS }, controller.signal);
      if (!controller.signal.aborted) setJob(result);
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e instanceof Error ? e.message : "Не удалось начать генерацию.");
      }
    } finally {
      submitLock.current = false;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  async function share(url: string) {
    if (sharing || !job) return;
    setSharing(true); setError("");
    try { await exportVideo(url, job.id, job.protected ? await token() : undefined); }
    catch { if (!live.current?.signal.aborted) setError("Не удалось сохранить MP4."); }
    finally { if (!live.current?.signal.aborted) setSharing(false); }
  }
  return <NavigationModal visible title="Создание видео" onBack={close} backTestID="video-back">
    <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
      <Text style={s.secondary}>Grok Imagine Video · около 8 сек. · 480p. Готовый ролик можно посмотреть и сохранить в MP4.</Text>
      <TextInput testID="video-prompt" accessibilityLabel="Описание видео" placeholder="Например: бумажный кораблик на озере на рассвете" placeholderTextColor="#adc0c5"
        multiline style={s.input} value={prompt} onChangeText={setPrompt} maxLength={2000} editable={!active && !busy} textAlignVertical="top" />
      <Pressable testID="video-submit" accessibilityRole="button" onPress={submit}
        disabled={!ready || !prompt.trim() || active || busy} style={[s.button, (!ready || !prompt.trim() || active || busy) && s.disabled]}>
        <Text style={[s.label, s.dark]}>Создать видео</Text>
      </Pressable>
      {(active || busy || (!ready && !error)) && <ActivityIndicator color="#89f3ce" />}
      {active && <Text accessibilityLiveRegion="polite" style={s.secondary}>Видео на {job.seconds} сек. готовится. Можно закрыть экран и вернуться позже.</Text>}
      {job?.status === "failed" && !busy && <Text style={s.error}>Последнее видео не удалось создать.</Text>}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {!ready && !!error && <Pressable accessibilityRole="button" style={s.choice} onPress={() => {setError(""); setRetry(retry + 1);}}>
        <Text style={s.label}>Проверить ещё раз</Text>
      </Pressable>}
      {job?.status === "completed" && job.url && <View style={s.result}>
        {(!job.protected || previewToken?.id === job.id) &&
          <Preview key={job.url} url={job.url} auth={job.protected ? previewToken?.value : undefined} />}
        <Pressable accessibilityRole="button" disabled={sharing} onPress={() => {if (job.url) void share(job.url);}} style={s.choice}>
          <Text style={s.label}>{sharing ? "Скачивание…" : "Сохранить / поделиться MP4"}</Text>
        </Pressable>
      </View>}
    </ScrollView>
  </NavigationModal>;
}

const s = StyleSheet.create({
  body: { padding: 18, gap: 16, width: "100%", maxWidth: 550, alignSelf: "center" },
  secondary: { color: "#adc0c5", fontSize: 15, lineHeight: 22 },
  input: { padding: 14, minHeight: 112, borderRadius: 16, backgroundColor: "#19292f", color: "white", fontSize: 16 },
  choice: { backgroundColor: "#19292f", borderRadius: 12, padding: 12, minHeight: 48, justifyContent: "center" },
  button: { backgroundColor: "#89f3ce", borderRadius: 14, minHeight: 50, alignItems: "center", justifyContent: "center" },
  label: { color: "white", fontWeight: "700" },
  dark: { color: "#091318" },
  disabled: { opacity: 0.45 },
  error: { color: "#ffafa4" },
  result: { gap: 10 },
  preview: { width: "100%", height: 245, borderRadius: 12, backgroundColor: "black" },
});
