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

export async function exportImage(uri: string) {
  const link = document.createElement("a");
  link.href = uri;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.download = "Luma";
  link.click();
}
