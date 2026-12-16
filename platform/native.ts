export const insets = { paddingTop: 18, paddingBottom: 10 };
import { shareExport } from "./shareExport";
import { File, Paths } from "expo-file-system";
import { shareAsync, isAvailableAsync } from "expo-sharing";
export async function exportImage(uri: string) {
  if (!(await isAvailableAsync())) throw Error("Sharing unavailable");
  if (uri.startsWith("file://")) {
    await shareAsync(uri);
    return;
  }
  const ext = uri.startsWith("data:image/jpeg")
    ? "jpg"
    : uri.startsWith("data:image/webp")
      ? "webp"
      : "png";
  const file = new File(Paths.cache, "luma-" + Date.now() + "." + ext);
  if (uri.startsWith("https://")) await File.downloadFileAsync(uri, file);
  else file.write(uri.split(",")[1], { encoding: "base64" });
  await shareExport(file);
}
