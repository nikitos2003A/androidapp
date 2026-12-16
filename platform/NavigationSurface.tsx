import type { ReactNode } from "react";
import { Keyboard, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { ArrowLeft } from "lucide-react-native";

const ink = "#091318", mint = "#89f3ce";

export function ScreenBackHeader({ title, onBack, backLabel = "Назад", action, disabled = false, testID }: {
  title: string; onBack: () => void; backLabel?: string; action?: ReactNode; disabled?: boolean; testID?: string;
}) {
  const close = () => {
    if (disabled) return;
    Keyboard.dismiss();
    onBack();
  };
  return <View style={s.bar} onAccessibilityEscape={close}>
    <View style={s.row}>
      <Pressable testID={testID} style={[s.back, disabled && s.disabled]}
        accessibilityRole="button" accessibilityLabel={backLabel} accessibilityState={{ disabled }}
        disabled={disabled} onPress={close}>
        <ArrowLeft color={mint} size={24} />
      </Pressable>
      <Text accessibilityRole="header" numberOfLines={1} style={s.title}>{title}</Text>
      {action}
    </View>
  </View>;
}

export function NavigationModal({ visible, title, backLabel, onBack, action, children, backTestID }: {
  visible: boolean; title: string; backLabel?: string; onBack: () => void;
  action?: ReactNode; children: ReactNode; backTestID?: string;
}) {
  const close = () => { Keyboard.dismiss(); onBack(); };
  return <Modal visible={visible} presentationStyle="fullScreen" animationType="fade"
    onRequestClose={close}>
    <SafeAreaProvider style={s.fill}>
      <SafeAreaView style={s.screen} edges={["top", "bottom", "left", "right"]}>
        <ScreenBackHeader title={title} backLabel={backLabel} onBack={onBack} action={action} testID={backTestID} />
        <View style={s.content}>{children}</View>
      </SafeAreaView>
    </SafeAreaProvider>
  </Modal>;
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  screen: { flex: 1, backgroundColor: ink },
  content: { flex: 1 },
  bar: { flexShrink: 0, backgroundColor: ink, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#21343c" },
  row: { width: "100%", maxWidth: 550, alignSelf: "center", flexDirection: "row",
    alignItems: "center", minHeight: 55, gap: 8, paddingHorizontal: 10 },
  back: { minHeight: 48, minWidth: 48, justifyContent: "center", alignItems: "center" },
  disabled: { opacity: 0.5 },
  title: { color: "white", fontWeight: "700", fontSize: 20, flex: 1 },
});
