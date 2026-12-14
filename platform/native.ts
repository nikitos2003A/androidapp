import { Share } from "react-native";

export const insets = { paddingTop: 18, paddingBottom: 10 };
export const useNativeDriver = true;

export async function shareMessage(
  message: string,
  _fallback: () => Promise<void>,
) {
  await Share.share({ message });
}

export async function voiceForm(uri: string) {
  const form = new FormData();
  // React Native accepts file descriptors, while the DOM declaration expects a Blob.
  form.append("file", {
    uri,
    name: "voice.m4a",
    type: "audio/mp4",
  } as unknown as Blob);
  return form;
}
