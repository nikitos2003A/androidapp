export type StudioImage = { uri: string; width: number; height: number };
export async function loadStudioImage(_uri: string): Promise<StudioImage> {
  throw Error("Мастерская кадра доступна в мобильном приложении.");
}
export function discardStudioImage(_image: StudioImage) {}
