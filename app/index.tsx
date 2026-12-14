import { useAccount } from "../account";
import { local } from "../locale";
import { UserRound } from "lucide-react-native";
import { useRouter } from "expo-router";
import React from "react";
import { View, ScrollView, useWindowDimensions } from "react-native";
import {
  Image,
  Moon,
  Brush,
  NotebookPen,
  Music,
  Flower2,
  Mountain,
  Headphones,
  BookOpen,
  ArrowUpRight,
} from "lucide-react-native";
import { Screen, T, Button, row, Composer, mint } from "../ui";
import { useChat } from "../conversation";
const commands = [
  ["Generate image", Image],
  ["Goodnight stories", Moon],
  ["Creative illustrations", Brush],
  ["Inspiring novels", NotebookPen],
  ["Play music", Music],
] as const;
const topics = [
  ["Recommendations for yoga poses", Flower2, mint],
  ["A travel logo for my next trip", Mountain, "#a4cbfe"],
  ["Music for studying", Headphones, "#edc0ff"],
  ["Inspiring novels", BookOpen, "#ffcb94"],
] as const;
export default function Home() {
  const { user, prefs, t } = useAccount();
  const name = user?.name || prefs.guest;
  const router = useRouter();
  const { send, busy } = useChat(),
    { height, width } = useWindowDimensions();
  const [all, toggle] = React.useState(false);
  return (
    <Screen home>
      <Button
        label={t("Profile", "Профиль")}
        onPress={() => router.push("/profile")}
        style={{
          alignSelf: "flex-end",
          marginRight: 22,
          width: 42,
          height: 42,
        }}
      >
        <UserRound color="white" size={21} />
      </Button>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: Math.max(12, height * 0.156 - 88),
          paddingBottom: 30,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <T bold size={30} style={{ textAlign: "center", lineHeight: 36 }}>
          {t("Hi", "Привет") +
            (name ? ", " + name : "") +
            "!\n" +
            t("How can I help you?", "Чем помочь?")}
        </T>
        <T
          size={18}
          color="#c0cbcf"
          style={{ textAlign: "center", marginTop: 12 }}
        >
          Your smart assistant is ready
        </T>
        <View
          style={{
            ...row,
            justifyContent: "center",
            flexWrap: "wrap",
            marginTop: 40,
            maxWidth: 352,
            alignSelf: "center",
            paddingHorizontal: 4,
          }}
        >
          {commands.map(([q, Icon]) => (
            <Button
              disabled={busy}
              label={q}
              key={q}
              onPress={() =>
                Icon === Image || Icon === Brush
                  ? router.push("/image")
                  : send(local(q, prefs.ru))
              }
              style={{
                ...row,
                paddingHorizontal: 12,
                paddingVertical: 8,
                gap: 6,
              }}
            >
              <Icon size={16} color="white" />
              <T size={14}>{q}</T>
            </Button>
          ))}
        </View>
        <View style={{ flex: 1, minHeight: 52 }} />
        <View
          style={{
            ...row,
            justifyContent: "space-between",
            paddingHorizontal: 24,
            marginBottom: 16,
          }}
        >
          <T size={18} bold>
            Popular topics
          </T>
          <Button
            label={all ? "Show less" : "See all"}
            hitSlop={10}
            onPress={() => toggle(!all)}
            style={{ backgroundColor: "transparent" }}
          >
            <T size={14} color="#b4c1cb">
              {all ? "Show less" : "See all"}
            </T>
          </Button>
        </View>
        <ScrollView
          horizontal={!all}
          key={String(all)}
          scrollEnabled={!all}
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{
            paddingHorizontal: 24,
            gap: 12,
            flexDirection: "row",
            flexWrap: all ? "wrap" : "nowrap",
          }}
        >
          {topics.map(([q, Icon, c]) => (
            <Button
              disabled={busy}
              key={q}
              label={q}
              onPress={() => send(local(q, prefs.ru))}
              style={{
                width: all ? (Math.min(width, 540) - 60) / 2 : 185,
                minHeight: 158,
                borderRadius: 24,
                alignItems: "stretch",
                justifyContent: "space-between",
                padding: 16,
                gap: 18,
              }}
            >
              <View style={{ ...row, justifyContent: "space-between" }}>
                <View
                  style={{
                    backgroundColor: c + "1c",
                    padding: 12,
                    borderRadius: 32,
                  }}
                >
                  <Icon size={30} color={c} strokeWidth={1.5} />
                </View>
                <ArrowUpRight size={17} color="#b9c9d3" />
              </View>
              <T>{q}</T>
            </Button>
          ))}
        </ScrollView>
      </ScrollView>
      <Composer busy={busy} send={send} />
    </Screen>
  );
}
