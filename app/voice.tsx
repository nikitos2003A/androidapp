import { useAccount } from "../account";
import { local } from "../locale";
import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Animated,
  View,
  ScrollView,
  AppState,
  useWindowDimensions,
  Switch,
} from "react-native";
import { Mic, Square, MessageSquare, X, Volume2 } from "lucide-react-native";
import { useRouter, useFocusEffect } from "expo-router";
import {
  ExpoSpeechRecognitionModule as recognizer,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import * as Speech from "expo-speech";
import { Screen, T, Header, Button, Orb, round, row, mint } from "../ui";
import { useChat } from "../conversation";
import { useNativeDriver } from "../platform/device";

type Phase = "Ready" | "Starting" | "Listening" | "Thinking" | "Speaking";
export default function Voice() {
  const { live: api, t, prefs } = useAccount();
  const r = useRouter(),
    { send, busy } = useChat();
  const [phase, change] = useState<Phase>("Ready"),
    [lang, language] = useState(prefs.ru ? "ru-RU" : "en-US"),
    [auto, toggle] = useState(false);
  const [phrase, set] = useState(""),
    [reply, show] = useState(""),
    [error, warn] = useState("");
  const current = useRef<Phase>("Ready"),
    generation = useRef(0),
    last = useRef(""),
    handsFree = useRef(false);
  const pending = useRef<AbortController | null>(null);
  const pulse = useRef(new Animated.Value(0)).current;
  const size = Math.min(190, useWindowDimensions().height * 0.22);
  const active = phase === "Listening" || phase === "Speaking";
  function transition(p: Phase) {
    current.current = p;
    change(p);
  }
  function cancel() {
    ++generation.current;
    pending.current?.abort();
    pending.current = null;
    const was = current.current;
    transition("Ready");
    handsFree.current = false;
    toggle(false);
    if (was === "Listening") recognizer.abort();
    if (was === "Speaking") void Speech.stop();
  }
  useFocusEffect(
    useCallback(() => {
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "background") cancel();
      });
      return () => {
        sub.remove();
        cancel();
      };
    }, []),
  );
  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence(
        [1, 0].map((toValue) =>
          Animated.timing(pulse, {
            toValue,
            duration: active ? 480 : 1450,
            useNativeDriver,
          }),
        ),
      ),
    );
    a.start();
    return () => a.stop();
  }, [active, pulse]);
  function fail(message: string) {
    cancel();
    warn(message);
  }
  async function listen() {
    if (current.current !== "Ready") return;
    const id = ++generation.current;
    transition("Starting");
    warn("");
    set("");
    show("");
    last.current = "";
    try {
      if (!recognizer.isRecognitionAvailable())
        return fail(
          "Speech recognition is unavailable. Try a supported device or use text chat.",
        );
      const permission = await recognizer.requestPermissionsAsync();
      if (id !== generation.current) return;
      if (!permission.granted)
        return fail("Allow microphone and speech recognition in Settings.");
      transition("Listening");
      recognizer.start({ lang, interimResults: true, continuous: false });
    } catch {
      if (id === generation.current)
        fail("Could not start speech recognition.");
    }
  }
  function speak(text: string) {
    const id = ++generation.current;
    transition("Speaking");
    try {
      Speech.speak(text, {
        language: /[а-яё]/i.test(text) ? "ru-RU" : "en-US",
        onDone: () => {
          if (id !== generation.current) return;
          transition("Ready");
          if (handsFree.current)
            setTimeout(() => {
              if (handsFree.current && id === generation.current) void listen();
            }, 400);
        },
        onError: () => {
          if (id === generation.current)
            fail("Playback failed. Try another system voice.");
        },
        onStopped: () => {
          if (id === generation.current) cancel();
        },
      });
    } catch {
      fail("Playback is unavailable.");
    }
  }
  useSpeechRecognitionEvent("result", (event) => {
    if (current.current !== "Listening") return;
    const text = event.results[0]?.transcript.trim();
    if (text) {
      last.current = text;
      set(text);
    }
  });
  useSpeechRecognitionEvent("error", (e) => {
    if (current.current === "Listening")
      fail(
        e.error === "no-speech"
          ? "No speech detected. Tap to try again."
          : "Recognition failed. Check permissions and connection.",
      );
  });
  useSpeechRecognitionEvent("end", () => {
    if (current.current !== "Listening") return;
    const q = last.current;
    if (!q) return fail("No speech detected. Tap to try again.");
    const id = generation.current;
    transition("Thinking");
    pending.current = new AbortController();
    void send(q, true, pending.current.signal).then((answer) => {
      if (id !== generation.current) return;
      if (!answer) return fail("No answer received. Check chat for details.");
      show(answer);
      speak(answer);
    });
  });
  const ready = phase === "Ready";
  return (
    <Screen>
      <Header />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 24,
          alignItems: "center",
          justifyContent: "space-evenly",
          gap: 18,
        }}
      >
        <View style={row}>
          {["ru-RU", "en-US"].map((l) => (
            <Button
              key={l}
              disabled={!ready}
              label={l}
              onPress={() => language(l)}
              style={{
                paddingHorizontal: 18,
                paddingVertical: 9,
                backgroundColor: l === lang ? "#207e71" : "#ffffff15",
              }}
            >
              <T>{l === "ru-RU" ? "Русский" : "English"}</T>
            </Button>
          ))}
        </View>
        <Animated.View
          style={{
            transform: [
              {
                scale: pulse.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.95, active ? 1.06 : 1.02],
                }),
              },
            ],
          }}
        >
          <Orb size={size} />
        </Animated.View>
        <T color={mint} size={19}>
          {api ? "" : t("Demo · ", "Демо · ")}
          {local(phase, prefs.ru)}
        </T>
        <T
          size={reply ? 16 : 21}
          color={reply ? "#c6d9db" : "white"}
          style={{ textAlign: "center" }}
        >
          {phrase ||
            (phase === "Listening"
              ? "Speak now…"
              : "Tap the mic to ask a question.")}
        </T>
        {!!reply && (
          <T size={20} style={{ textAlign: "center" }}>
            {reply}
          </T>
        )}
        {!!error && <T color="#ffbebb">{error}</T>}
        <View
          style={{ ...row, width: "100%", justifyContent: "space-between" }}
        >
          <Button
            label="Open chat"
            style={round}
            onPress={() => {
              cancel();
              r.navigate("/chat");
            }}
          >
            <MessageSquare color="white" size={20} />
          </Button>
          <View
            style={{
              borderRadius: 70,
              padding: 12,
              borderWidth: 1,
              borderColor: "#5deaca55",
            }}
          >
            <Button
              label={ready ? "Microphone" : "Stop"}
              disabled={ready && busy}
              onPress={() => {
                if (ready) void listen();
                else if (phase === "Listening") {
                  handsFree.current = false;
                  toggle(false);
                  recognizer.stop();
                } else cancel();
              }}
              style={{
                width: 84,
                height: 84,
                borderRadius: 42,
                backgroundColor: "#20a48e",
              }}
            >
              {ready ? (
                <Mic color="white" size={34} />
              ) : (
                <Square color="white" fill="white" />
              )}
            </Button>
          </View>
          <Button
            label="Close"
            style={round}
            onPress={() => {
              cancel();
              r.dismissTo("/");
            }}
          >
            <X color="white" />
          </Button>
        </View>
        {ready && !!reply && (
          <Button
            label="Replay"
            style={{ ...row, padding: 10 }}
            onPress={() => speak(reply)}
          >
            <Volume2 color="white" size={18} />
            <T>Replay</T>
          </Button>
        )}
        <View style={row}>
          <T>Hands-free</T>
          <Switch
            accessibilityLabel={t("Hands-free", "Без нажатий")}
            value={auto}
            onValueChange={(v) => {
              handsFree.current = v;
              toggle(v);
            }}
          />
        </View>
        <T size={13} color="#c0cbcf" style={{ textAlign: "center" }}>
          {auto
            ? t(
                "The mic restarts after each reply. ",
                "Микрофон включается после ответа. ",
              )
            : ""}
          {t(
            "Speech uses your device’s recognition service. ",
            "Речь распознаёт служба устройства. ",
          )}
          {api
            ? t("Text is sent to Nyxos.", "Текст отправляется в Nyxos.")
            : t("Replies are simulated.", "Ответы демонстрационные.")}
        </T>
      </ScrollView>
    </Screen>
  );
}
