import { useNativeDriver, voiceForm } from "../platform/device";
import React, { useEffect, useRef, useState } from "react";
import { Animated, View, ScrollView, useWindowDimensions } from "react-native";
import { Mic, Square, MessageSquare, X } from "lucide-react-native";
import { useRouter } from "expo-router";
import {
  useAudioRecorder,
  RecordingPresets,
  AudioModule,
  setAudioModeAsync,
} from "expo-audio";
import { Screen, T, Header, Button, Orb, round, row, mint } from "../ui";
import { api, useChat } from "../conversation";
const example =
  "Hi, play my favorite playlist to accompany me while studying my assignments.";
export default function Voice() {
  const r = useRouter(),
    { send, busy } = useChat();
  const [active, toggle] = useState(false),
    [waiting, wait] = useState(false),
    [phrase, set] = useState(api ? "" : example);
  const pulse = useRef(new Animated.Value(0)).current;
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const size = Math.min(211, useWindowDimensions().height * 0.25);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (api)
        setAudioModeAsync({ allowsRecording: false }).catch(console.warn);
    };
  }, []);
  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence(
        [1, 0].map((toValue) =>
          Animated.timing(pulse, {
            toValue,
            duration: active ? 500 : 1600,
            useNativeDriver,
          }),
        ),
      ),
    );
    a.start();
    return () => a.stop();
  }, [active]);
  async function record() {
    if (!api) {
      toggle(!active);
      return;
    }
    wait(true);
    try {
      if (!active) {
        if (!(await AudioModule.requestRecordingPermissionsAsync()).granted) {
          set("Allow microphone access to record.");
          return;
        }
        if (!alive.current) return;
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        await recorder.prepareToRecordAsync();
        recorder.record();
        toggle(true);
        set("");
      } else {
        await recorder.stop();
        toggle(false);
        await setAudioModeAsync({ allowsRecording: false });
        const uri = recorder.uri;
        if (!uri) throw Error();
        const form = await voiceForm(uri);
        const res = await fetch(api + "/transcribe", {
          method: "POST",
          body: form,
        });
        if (!res.ok) throw Error();
        const { text } = await res.json();
        if (!text?.trim()) throw Error();
        set(text);
      }
    } catch {
      toggle(false);
      set("Recording unavailable. Please try again.");
    } finally {
      wait(false);
    }
  }
  const valid =
    phrase &&
    !["Allow microphone", "Recording unavailable"].some((t) =>
      phrase.startsWith(t),
    );
  return (
    <Screen>
      <Header />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: "center",
          justifyContent: "space-evenly",
          gap: 20,
          paddingHorizontal: 24,
        }}
      >
        <View style={{ alignItems: "center", gap: 20 }}>
          <Animated.View
            style={{
              transform: [
                {
                  scale: pulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.95, active ? 1.08 : 1.02],
                  }),
                },
              ],
            }}
          >
            <Orb size={size} />
          </Animated.View>
          <T color={mint} size={20}>
            {waiting
              ? "Please wait…"
              : !api
                ? active
                  ? "Demo · Listening animation"
                  : "Demo · Sample request"
                : active
                  ? "Luma is listening…"
                  : valid
                    ? "Ready to send"
                    : "Tap the mic to speak"}
          </T>
        </View>
        <T size={23} style={{ textAlign: "center", lineHeight: 30 }}>
          {phrase ||
            (active
              ? "Tap stop to transcribe."
              : "Record a question for Luma.")}
        </T>
        <View
          style={{ ...row, width: "100%", justifyContent: "space-between" }}
        >
          <Button
            disabled={active || waiting || busy}
            label="Open chat"
            style={round}
            onPress={() => r.navigate("/chat")}
          >
            <MessageSquare color="white" size={20} />
          </Button>
          <View
            style={{
              width: 154,
              height: 154,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {[106, 130, 154].map((d, i) => (
              <Animated.View
                key={d}
                style={{
                  position: "absolute",
                  width: d,
                  height: d,
                  borderRadius: d,
                  borderColor: mint,
                  borderWidth: 1,
                  opacity: pulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.21 - i * 0.06, 0.55 - i * 0.14],
                  }),
                }}
              />
            ))}
            <Button
              label={active ? "Stop" : "Microphone"}
              disabled={waiting}
              onPress={record}
              style={{ width: 86, height: 86, backgroundColor: "#20a48e" }}
            >
              {active ? (
                <Square color="white" fill="white" />
              ) : (
                <Mic color="white" size={34} />
              )}
            </Button>
          </View>
          <Button label="Close" style={round} onPress={() => r.dismissTo("/")}>
            <X color="white" />
          </Button>
        </View>
        {valid && !active && !waiting && (
          <Button
            disabled={busy}
            label="Send to chat"
            style={{ padding: 12, paddingHorizontal: 24 }}
            onPress={() => {
              r.back();
              send(phrase);
            }}
          >
            <T>Send to chat</T>
          </Button>
        )}
      </ScrollView>
    </Screen>
  );
}
