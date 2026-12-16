import { useEffect } from "react";
import { sweepExports } from "./shareExport";
import { AppState } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import {
  isGalleryOwner, galleryFilename, parseGalleryFilename, planGalleryCleanup,
} from "../galleryRetention";
import type { GalleryItem } from "./galleryStore";
import type { Ratio } from "../client";
import type { StudioImage } from "./studioImage";

const folder = () => new Directory(Paths.document, "LumaGallery");
const ownerFolder = (owner: string) => {
  if (!isGalleryOwner(owner)) throw Error("Не удалось открыть галерею этого аккаунта.");
  return new Directory(folder(), owner.toLowerCase());
};
const listeners = new Set<() => void>();
let reschedule: (() => void) | undefined;

export function watchGallery(onChange: () => void) {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
}

function list(dir: Directory) { return dir.exists ? dir.list() : []; }
function remove(file: File) { if (file.exists) file.delete(); }
function emit() { for (const listener of listeners) listener(); }

function sweep(now: number) {
  let nearest: number | undefined;
  let retry = false;
  try {
    for (const dir of list(folder())) {
      if (!(dir instanceof Directory) || !isGalleryOwner(dir.name)) continue;
      const files = list(dir).filter((item): item is File => item instanceof File);
      const plan = planGalleryCleanup(files.map((file) => file.name), now);
      for (const item of plan.expired) {
        try { remove(new File(dir, item.name)); }
        catch { retry = true; }
      }
      if (plan.nextExpiry !== undefined) nearest = Math.min(nearest ?? Infinity, plan.nextExpiry);
    }
  } catch { retry = true; }
  return retry ? Math.min(nearest ?? Infinity, now + 60_000) : nearest;
}

export function useGalleryLifetime() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function check() {
      if (timer !== undefined) clearTimeout(timer);
      sweepExports();
      const expiry = sweep(Date.now());
      emit();
      if (expiry !== undefined) timer = setTimeout(check, Math.max(50, expiry - Date.now()));
    }
    reschedule = check;
    check();
    const sub = AppState.addEventListener("change", (state) => { if (state === "active") check(); });
    return () => {
      sub.remove();
      if (timer !== undefined) clearTimeout(timer);
      if (reschedule === check) reschedule = undefined;
    };
  }, []);
}

export function listGallery(owner: string): GalleryItem[] {
  const dir = ownerFolder(owner);
  const files = list(dir).filter((item): item is File => item instanceof File);
  return planGalleryCleanup(files.map((file) => file.name), Date.now()).recent
    .map((record) => ({ ...record, uri: new File(dir, record.name).uri }));
}

export function saveToGallery(owner: string, image: StudioImage, ratio: Ratio) {
  const dir = ownerFolder(owner);
  dir.create({ idempotent: true, intermediates: true });
  const key = Array.from({ length: 10 }, () => Math.floor(Math.random() * 36).toString(36)).join("");
  const name = galleryFilename(Date.now(), image.width, image.height, ratio, key);
  const out = new File(dir, name);
  if (out.exists) throw Error("Не удалось выбрать имя файла.");
  try {
    new File(image.uri).copy(out);
  } catch (e) {
    // Expo's local copy is synchronous. Remove a partial copy, if any.
    try { remove(out); } catch {}
    throw e;
  }
  if (reschedule) reschedule(); else emit();
}

export function removeFromGallery(owner: string, name: string) {
  if (!parseGalleryFilename(name)) throw Error("Не удалось найти файл.");
  remove(new File(ownerFolder(owner), name));
  if (reschedule) reschedule(); else emit();
}
