export type StudioImage = { uri: string; width: number; height: number };
export async function loadStudioImage(_uri: string, _squareSize?: number): Promise<StudioImage> {
  throw Error("Мастерская кадра доступна в мобильном приложении.");
}
export function discardStudioImage(_image: StudioImage) {}
