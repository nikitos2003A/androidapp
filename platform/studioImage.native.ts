import { File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat, type ImageRef } from "expo-image-manipulator";
import { frameCrop, type ExportRatio, type Focus } from "../framing";
import { imageData } from "../client";
import { imageZip } from "../imageArchive";

let serial = 0;
const temporary = (suffix: string) => new File(Paths.cache, "luma-" + Date.now() + "-" + serial++ + suffix);
const remove = (file: File) => { try { if (file.exists) file.delete(); } catch {} };
const JPEG_LIMIT = 6_990_508;

export async function loadStudioImage(uri: string, squareSize?: number) {
  const source = temporary(".img");
  try {
    if (uri.startsWith("https://")) await File.downloadFileAsync(uri, source);
    else if (/^data:image\/(?:png|jpe?g|webp);base64,/i.test(uri))
      source.write(uri.slice(uri.indexOf(",") + 1), { encoding: "base64" });
    else throw Error("Не удалось открыть изображение.");
    const ref = await ImageManipulator.manipulate(source.uri).renderAsync();
    try {
      if (ref.width < 16 || ref.height < 16) throw Error("Изображение слишком маленькое.");
      if (squareSize && (ref.width !== squareSize || ref.height !== squareSize)) {
        const area = frameCrop(ref.width, ref.height, "1:1");
        const context = ImageManipulator.manipulate(ref);
        if (area.width !== ref.width || area.height !== ref.height) context.crop(area);
        if (area.width !== squareSize) context.resize({ width: squareSize, height: squareSize });
        const square = await context.renderAsync();
        try {
          const file = await square.saveAsync({ format: SaveFormat.PNG });
          return { uri: file.uri, width: square.width, height: square.height };
        } finally { square.release(); }
      }
      const file = await ref.saveAsync({ format: SaveFormat.PNG });
      return { uri: file.uri, width: ref.width, height: ref.height };
    } finally { ref.release(); }
  } finally { remove(source); }
}

export type StudioImage = Awaited<ReturnType<typeof loadStudioImage>>;
export function discardStudioImage(image: StudioImage) { remove(new File(image.uri)); }

export async function makeEditReference(image: StudioImage) {
  let max = Math.min(1600, Math.max(image.width, image.height));
  for (const quality of [0.85, 0.72, 0.62, 0.5]) {
    const context = ImageManipulator.manipulate(image.uri);
    if (Math.max(image.width, image.height) > max)
      context.resize(image.width >= image.height ? { width: max } : { height: max });
    const ref = await context.renderAsync();
    let file: File | undefined;
    try {
      const output = await ref.saveAsync({ format: SaveFormat.JPEG, compress: quality, base64: true });
      file = new File(output.uri);
      if (output.base64 && output.base64.length <= JPEG_LIMIT) return imageData(output.base64).data;
    } finally { if (file) remove(file); ref.release(); }
    max = Math.floor(max * 0.75);
  }
  throw Error("Не удалось подготовить исходник размером до 5 МБ.");
}

export async function createExports(image: StudioImage, frames: { ratio: ExportRatio; focus: Focus }[], squareSize?: number) {
  if (!frames.length) throw Error("Выберите формат.");
  const files: File[] = [];
  let archive: File | undefined;
  try {
    for (const { ratio, focus } of frames) {
      const area = frameCrop(image.width, image.height, ratio, focus);
      const context = ImageManipulator.manipulate(image.uri).crop(area);
      if (squareSize && area.width !== squareSize) context.resize({ width: squareSize, height: squareSize });
      const ref: ImageRef = await context.renderAsync();
      try {
        const output = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.94 });
        files.push(new File(output.uri));
      } finally { ref.release(); }
    }
    if (files.length === 1) return files.pop()!;
    const items = [];
    for (let i = 0; i < files.length; i++) {
      items.push({ name: "Luma-" + frames[i].ratio.replace(":", "x") + ".jpg", data: await files[i].bytes() });
    }
    archive = temporary(".zip");
    archive.write(imageZip(items));
    const output = archive;
    archive = undefined;
    return output;
  } finally {
    for (const file of files) remove(file);
    if (archive) remove(archive);
  }
}
