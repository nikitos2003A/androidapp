import type { Ratio } from "../client";
import type { StudioImage } from "./studioImage";
export type ResultStudioProps = {
  image: StudioImage; original?: StudioImage; ratio: Ratio; busy: boolean;
  onEdit: (prompt: string, reference: string) => Promise<boolean>;
  onOperation: (active: boolean) => void; onCancel: () => void; onClose: () => void; onPanning: (active: boolean) => void;
};
export default function ResultStudio(_props: ResultStudioProps) { return null; }
