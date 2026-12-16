import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import { shareAsync, type SharingOptions } from "expo-sharing";

// Android's chooser can resolve before the receiving app reads its content URI.
// Only disposable exports go here, never an original or a gallery file.
const graceMs = 60 * 60 * 1000;
const outbox = () => new Directory(Paths.cache, "LumaExports");
function remove(file: File) { try { if (file.exists) file.delete(); } catch {} }

export function sweepExports() {
  if (Platform.OS !== "android") return;
  try {
    const dir = outbox();
    if (!dir.exists) return;
    const cutoff = Date.now() - graceMs;
    for (const file of dir.list()) {
      if (file instanceof File && (file.modificationTime ?? 0) <= cutoff) remove(file);
    }
  } catch { /* Retry on the next launch or resume. */ }
}

export async function shareExport(file: File, options?: SharingOptions) {
  let handedOff = false;
  try {
    if (Platform.OS === "android") {
      const dir = outbox();
      dir.create({ idempotent: true, intermediates: true });
      file.move(dir);
    }
    await shareAsync(file.uri, options);
    handedOff = true;
  } finally {
    if (Platform.OS === "android" && handedOff) setTimeout(() => remove(file), graceMs);
    else remove(file);
  }
}
