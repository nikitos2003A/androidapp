export type StudioImage = { uri: string; width: number; height: number };
export async function loadStudioImage(_uri: string): Promise<StudioImage> {
  throw Error("Мастерская кадра доступна на iPhone.");
}
export function discardStudioImage(_image: StudioImage) {}
