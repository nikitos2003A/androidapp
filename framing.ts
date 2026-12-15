export const exportRatios = ["1:1", "4:5", "2:3", "3:2", "9:16", "16:9"] as const;
export type ExportRatio = (typeof exportRatios)[number];
export type Focus = { x: number; y: number };
export const centered: Focus = { x: 0.5, y: 0.5 };
export function clamp(value: number) {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0.5));
}
export function frameCrop(w: number, h: number, ratio: ExportRatio, focus = centered) {
  const [x, y] = ratio.split(":").map(Number);
  const unit = Math.floor(Math.min(w / x, h / y));
  if (unit < 1) throw Error("Изображение слишком маленькое.");
  const width = unit * x;
  const height = unit * y;
  return { originX: Math.round((w - width) * clamp(focus.x)),
    originY: Math.round((h - height) * clamp(focus.y)), width, height };
}
export function moveFrame(focus: Focus, dx: number, dy: number, scale: number, roomX: number, roomY: number) {
  return {
    x: roomX > 0 && scale > 0 ? clamp(focus.x - dx / scale / roomX) : focus.x,
    y: roomY > 0 && scale > 0 ? clamp(focus.y - dy / scale / roomY) : focus.y,
  };
}
