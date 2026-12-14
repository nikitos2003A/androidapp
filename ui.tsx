import { useAccount } from "./account";
import { local } from "./locale";
import { insets, keyboardBehavior } from "./platform/device";
import React from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  TextInput,
  StatusBar,
  type TextProps,
  type PressableProps,
  type ViewStyle,
} from "react-native";
import Svg, {
  Defs,
  RadialGradient,
  Stop,
  Rect,
  Path,
  Circle,
} from "react-native-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ChevronLeft, AudioLines, SendHorizontal } from "lucide-react-native";
export const glass = "#ffffff17",
  mint = "#5deaca",
  row: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 8 };
export function T({
  size = 16,
  bold,
  color = "white",
  style,
  ...p
}: TextProps & { size?: number; bold?: boolean; color?: string }) {
  const { prefs } = useAccount();
  const content =
    typeof p.children === "string" && !p.selectable
      ? local(p.children, prefs.ru)
      : p.children;
  return (
    <Text
      {...p}
      children={content}
      style={[
        {
          color,
          fontFamily: prefs.ru
            ? undefined
            : bold
              ? "Urbanist_600SemiBold"
              : "Urbanist_400Regular",
          fontSize: size,
          fontWeight: prefs.ru && bold ? "600" : undefined,
        },
        style,
      ]}
    />
  );
}
export function Button({
  label,
  style,
  ...p
}: Omit<PressableProps, "style"> & { label: string; style?: ViewStyle }) {
  const {
    prefs: { ru },
  } = useAccount();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={local(label, ru)}
      {...p}
      style={({ pressed }) => [
        {
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 40,
          backgroundColor: glass,
        },
        style,
        pressed && { opacity: 0.6 },
      ]}
    />
  );
}
export const round = { width: 48, height: 48 };
export function Screen({
  children,
  home = false,
}: React.PropsWithChildren<{ home?: boolean }>) {
  const prefix = "bg" + React.useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <View style={{ flex: 1, backgroundColor: "#080f1a" }}>
      <StatusBar barStyle="light-content" />
      <Svg
        style={StyleSheet.absoluteFill}
        height="100%"
        width="100%"
        pointerEvents="none"
      >
        {(
          [
            ["a", "80%", home ? "6%" : "0%", "83%", "29%", "#1b6267"],
            ["b", "0%", home ? "11%" : "-5%", "68%", "23%", "#309a67"],
            ["c", "83%", "100%", "79%", "43%", "#17374b"],
          ] as const
        ).map(([id, cx, cy, rx, ry, c]) => (
          <React.Fragment key={id}>
            <Defs>
              <RadialGradient id={prefix + id} cx={cx} cy={cy} rx={rx} ry={ry}>
                <Stop offset="0" stopColor={c} />
                <Stop offset="1" stopColor={c} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect
              width="100%"
              height="100%"
              fill={"url(#" + prefix + id + ")"}
            />
          </React.Fragment>
        ))}
      </Svg>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={keyboardBehavior}
          style={{
            flex: 1,
            ...insets,
            width: "100%",
            maxWidth: 540,
            alignSelf: "center",
          }}
        >
          {children}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
export function Header({ children }: React.PropsWithChildren) {
  const router = useRouter();
  return (
    <View
      style={{
        ...row,
        paddingHorizontal: 24,
        justifyContent: "space-between",
        marginBottom: 24,
      }}
    >
      <Button
        label="Go back"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/")
        }
        style={round}
      >
        <ChevronLeft color="white" />
      </Button>
      <T bold size={20}>
        Luma
      </T>
      {children || <View style={round} />}
    </View>
  );
}
export function Composer({
  send,
  busy = false,
}: {
  busy?: boolean;
  send: (q: string) => void;
}) {
  const { t, prefs } = useAccount();
  const [v, set] = React.useState("");
  const r = useRouter();
  function submit() {
    if (busy) return;
    if (v.trim()) {
      send(v.trim());
      set("");
    } else r.navigate("/chat");
  }
  return (
    <View style={{ ...row, paddingHorizontal: 24, marginTop: 12 }}>
      <View
        style={{
          ...row,
          backgroundColor: glass,
          borderRadius: 40,
          flex: 1,
          paddingLeft: 16,
        }}
      >
        <TextInput
          maxLength={8000}
          accessibilityLabel={t("Message", "Сообщение")}
          value={v}
          onChangeText={set}
          placeholder={t("Type a message...", "Введите сообщение…")}
          placeholderTextColor="#a1acb9"
          onSubmitEditing={submit}
          returnKeyType="send"
          style={{
            flex: 1,
            minWidth: 0,
            color: "white",
            fontFamily: prefs.ru ? undefined : "Urbanist_400Regular",
            fontSize: 16,
            height: 48,
            outlineWidth: 0,
          }}
        />
        <Button
          disabled={busy}
          label="Voice assistant"
          onPress={() => r.navigate("/voice")}
          style={{ ...round, backgroundColor: "transparent" }}
        >
          <AudioLines color="white" size={20} />
        </Button>
      </View>
      <Button
        disabled={busy}
        label={v.trim() ? "Send" : "Open chat"}
        onPress={submit}
        style={{ ...round, backgroundColor: "#20a48e" }}
      >
        <SendHorizontal size={23} color="white" strokeWidth={1.6} />
      </Button>
    </View>
  );
}
export function Orb({ size = 44 }: { size?: number }) {
  const pearl = "orb" + React.useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Defs>
        <RadialGradient id={pearl} cx="30%" cy="24%" rx="85%" ry="85%">
          <Stop offset="0" stopColor="white" />
          <Stop offset=".46" stopColor="#b8ffe6" />
          <Stop offset=".8" stopColor="#44d9bd" />
          <Stop offset="1" stopColor="#207f99" />
        </RadialGradient>
      </Defs>
      <Circle cx="100" cy="100" r="99" fill={"url(#" + pearl + ")"} />
      {Array.from({ length: 16 }, (_, i) => (
        <Path
          key={i}
          d={`M 6 104 C 58 ${5 + i * 10} 143 ${205 - i * 12} 194 96`}
          stroke="white"
          strokeWidth="2"
          opacity=".65"
          fill="none"
        />
      ))}
    </Svg>
  );
}
