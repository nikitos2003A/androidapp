import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { cropArea, type Ratio } from "../client";
import { File, Paths } from "expo-file-system";
export async function formatImage(uri: string, ratio: Ratio) {
  const source = new File(Paths.cache, "source-" + Date.now() + ".img");
  try {
    if (uri.startsWith("https://")) await File.downloadFileAsync(uri, source);
    else source.write(uri.split(",")[1], { encoding: "base64" });
    const context = ImageManipulator.manipulate(source.uri);
    const original = await context.renderAsync();
    const crop = cropArea(original.width, original.height, ratio);
    const result =
      crop.width === original.width && crop.height === original.height
        ? original
        : await ImageManipulator.manipulate(original).crop(crop).renderAsync();
    return (await result.saveAsync({ format: SaveFormat.PNG })).uri;
  } finally {
    if (source.exists) source.delete();
  }
}
