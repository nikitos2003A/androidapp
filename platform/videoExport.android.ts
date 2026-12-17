import * as FS from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

const root = FS.cacheDirectory ? FS.cacheDirectory + "luma-video/" : "";
export const CacheDirectory = {
  sweep() {
    if (root) void (async () => {
      for (const name of await FS.readDirectoryAsync(root)) {
        const uri = root + name;
        const info = await FS.getInfoAsync(uri);
        if (info.exists && info.modificationTime && Date.now() / 1000 - info.modificationTime > 3600)
          await FS.deleteAsync(uri, { idempotent: true });
      }
    })().catch(() => undefined);
  },
};

export async function exportVideo(url: string, id: string, auth?: string) {
  if (!root || !/^https:\/\//.test(url) || !/^[0-9a-f-]{36}$/.test(id) || !(await Sharing.isAvailableAsync())) throw Error("export");
  await FS.makeDirectoryAsync(root, { intermediates: true });
  const file = root + id + ".mp4";
  try {
    const result = await FS.downloadAsync(url, file, auth ? { headers: { Authorization: "Bearer " + auth } } : undefined);
    if (result.status !== 200 || !result.headers["Content-Type"]?.toLowerCase().startsWith("video/") &&
        !Object.entries(result.headers).some(([key, value]) => key.toLowerCase() === "content-type" && /^(video\/mp4|application\/octet-stream)(;|$)/i.test(value))) throw Error("download");
    await Sharing.shareAsync(file, { mimeType: "video/mp4", dialogTitle: "Сохранить видео Luma" });
  } catch (e) {
    await FS.deleteAsync(file, { idempotent: true }).catch(() => undefined);
    throw e;
  }
}
