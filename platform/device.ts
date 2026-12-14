// Web fallback. Metro resolves device.ios.ts or device.android.ts on phones.
export const keyboardBehavior = undefined;
export const insets = { paddingTop: 36, paddingBottom: 30 };
export const useNativeDriver = false;

export async function shareMessage(
  message: string,
  fallback: () => Promise<void>,
) {
  if (!navigator.share) return fallback();
  await navigator.share({ text: message });
}

export async function voiceForm(uri: string) {
  const form = new FormData();
  form.append("file", await (await fetch(uri)).blob(), "voice.webm");
  return form;
}
