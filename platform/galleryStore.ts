import type { Ratio } from "../client";
import type { GalleryRecord } from "../galleryRetention";
import type { StudioImage } from "./studioImage";

export type GalleryItem = GalleryRecord & { uri: string };
export function useGalleryLifetime() { /* No gallery on web or Android. */ }
export function watchGallery(_onChange: () => void) { return () => {}; }
export function listGallery(_owner: string): GalleryItem[] { return []; }
export function saveToGallery(_owner: string, _image: StudioImage, _ratio: Ratio) {}
export function removeFromGallery(_owner: string, _name: string) {}
