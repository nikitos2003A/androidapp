import type { Ratio } from "./client";

export const galleryLifetimeMs = 48 * 60 * 60 * 1000;
const ratios = ["1:1", "2:3", "3:2", "9:16", "16:9"] as const;
const filePattern = /^(\d{13})-(\d{1,5})x(\d{1,5})-(1x1|2x3|3x2|9x16|16x9)-([a-z0-9]{6,16})\.png$/;
export type GalleryRecord = {
  name: string; createdAt: number; expiresAt: number; width: number; height: number; ratio: Ratio;
};

export function isGalleryOwner(owner: string) {
  return /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(owner);
}

export function galleryFilename(createdAt: number, width: number, height: number, ratio: Ratio, key: string) {
  const name = `${createdAt}-${width}x${height}-${ratio.replace(":", "x")}-${key}.png`;
  if (!parseGalleryFilename(name)) throw Error("Не удалось создать файл галереи.");
  return name;
}

export function parseGalleryFilename(name: string): GalleryRecord | undefined {
  const m = filePattern.exec(name);
  if (!m) return;
  const createdAt = Number(m[1]), width = Number(m[2]), height = Number(m[3]);
  const ratio = ratios.find((r) => r.replace(":", "x") === m[4]);
  if (!ratio || width < 16 || height < 16 || !Number.isSafeInteger(createdAt)) return;
  return { name, createdAt, expiresAt: createdAt + galleryLifetimeMs, width, height, ratio };
}

export function activeGalleryRecord(record: GalleryRecord, now: number) {
  // Do not retain items longer due to a device clock rolled significantly backwards.
  return record.createdAt <= now + 60_000 && now < record.expiresAt;
}

export function planGalleryCleanup(names: string[], now: number) {
  const records = names.map(parseGalleryFilename).filter((record) => record !== undefined);
  const recent = records.filter((r) => activeGalleryRecord(r, now)).sort((a, b) => b.createdAt - a.createdAt);
  return {
    recent,
    expired: records.filter((r) => !activeGalleryRecord(r, now)),
    nextExpiry: recent.at(-1)?.expiresAt,
  };
}
