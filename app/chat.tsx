import { useAccount } from "../account";
import { local } from "../locale";
import { shareMessage } from "../platform/device";
import React, { useRef, useState } from "react";
import { View, ScrollView } from "react-native";
import {
  Ellipsis,
  Copy,
  Share2,
  ChevronDown,
  ChevronUp,
  MessagesSquare,
} from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import {
  Screen,
  T,
  Header,
  Composer,
  Button,
  Orb,
  round,
  row,
  glass,
  mint,
} from "../ui";
import { useChat, suggestions } from "../conversation";
export default function Chat() {
  const { prefs, live } = useAccount();
  const { items, busy, send, clear, syncError } = useChat();
  const [menu, show] = useState(false),
    [open, expand] = useState(true),
    [copied, mark] = useState(-1);
  const scroll = useRef<ScrollView>(null);
  async function copy(s: string, i: number) {
    try {
      await Clipboard.setStringAsync(s);
      mark(i);
      setTimeout(() => mark(-1), 1600);
    } catch {
      mark(-2);
    }
  }
  async function share(s: string, i: number) {
    try {
      await shareMessage(s, () => copy(s, i));
    } catch {}
  }
  return (
    <Screen>
      <Header>
        <Button
          label="Conversation options"
          onPress={() => show(!menu)}
          style={round}
        >
          <Ellipsis color="white" />
        </Button>
      </Header>
      {menu && (
        <View style={{ ...row, justifyContent: "center", marginBottom: 12 }}>
          <Button
            label="Clear conversation"
            style={{ padding: 12 }}
            onPress={() => {
              clear();
              show(false);
            }}
          >
            <T color="#ffbebb">Clear conversation</T>
          </Button>
          <Button
            label="Cancel"
            style={{ padding: 12 }}
            onPress={() => show(false)}
          >
            <T>Cancel</T>
          </Button>
        </View>
      )}
      <ScrollView
        ref={scroll}
        onContentSizeChange={() => scroll.current?.scrollToEnd()}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 24,
          gap: 26,
          paddingBottom: 16,
        }}
      >
        {items.map(({ role, content: raw, error }, i) => {
          const content =
            error || (!i && role === "assistant") ? local(raw, prefs.ru) : raw;
          return role === "user" ? (
            <View
              key={i}
              style={{
                alignSelf: "flex-end",
                maxWidth: "86%",
                backgroundColor: "white",
                paddingVertical: 14,
                paddingHorizontal: 16,
                borderRadius: 24,
              }}
            >
              <T selectable color="#080f1a">
                {content}
              </T>
            </View>
          ) : (
            <View key={i} style={{ ...row, alignItems: "flex-start", gap: 12 }}>
              <Orb size={40} />
              <View style={{ flex: 1 }}>
                <View
                  style={{
                    backgroundColor: glass,
                    paddingVertical: 14,
                    paddingHorizontal: 16,
                    borderRadius: 22,
                  }}
                >
                  <T selectable style={{ lineHeight: 22 }}>
                    {content}
                  </T>
                </View>
                <View
                  style={{
                    ...row,
                    marginLeft: 0,
                    flexWrap: "wrap",
                    marginTop: -3,
                  }}
                >
                  {["Copy", "Share"].map((title, j) => (
                    <Button
                      label={title}
                      key={title}
                      style={{
                        ...row,
                        gap: 4,
                        paddingVertical: 7,
                        paddingHorizontal: 11,
                        backgroundColor: "#252f3c",
                      }}
                      onPress={() => (j ? share(content, i) : copy(content, i))}
                    >
                      {j ? (
                        <Share2 size={13} color="white" />
                      ) : (
                        <Copy size={13} color="white" />
                      )}
                      <T size={12}>{!j && copied === i ? "Copied" : title}</T>
                    </Button>
                  ))}
                </View>
              </View>
            </View>
          );
        })}
        {busy ? (
          <T color={mint}>Luma is typing…</T>
        ) : (
          <View
            style={{
              marginLeft: 52,
              borderRadius: 20,
              backgroundColor: glass,
              overflow: "hidden",
            }}
          >
            <Button
              label="Quick reply suggestions"
              onPress={() => expand(!open)}
              style={{ ...row, padding: 15, borderRadius: 0 }}
            >
              <MessagesSquare size={18} color="white" />
              <T style={{ flex: 1 }}>Quick reply suggestions</T>
              {open ? (
                <ChevronDown color="white" />
              ) : (
                <ChevronUp color="white" />
              )}
            </Button>
            {open &&
              suggestions.map((q) => (
                <Button
                  label={q}
                  key={q}
                  onPress={() => send(local(q, prefs.ru))}
                  style={{
                    backgroundColor: "transparent",
                    paddingHorizontal: 14,
                    paddingVertical: 11,
                    alignItems: "flex-start",
                  }}
                >
                  <T size={14}>{q}</T>
                </Button>
              ))}
          </View>
        )}
      </ScrollView>
      {copied === -2 && (
        <T style={{ textAlign: "center" }}>Clipboard unavailable</T>
      )}
      {syncError && (
        <T color="#ffbebb">
          {prefs.ru ? "Ошибка синхронизации" : "Sync failed"}
        </T>
      )}
      {!live && (
        <T size={12} color="#a6b8bf" style={{ textAlign: "center" }}>
          Demo · Sample replies
        </T>
      )}
      <Composer
        send={(q) => {
          if (!busy) send(q);
        }}
        busy={busy}
      />
    </Screen>
  );
}
