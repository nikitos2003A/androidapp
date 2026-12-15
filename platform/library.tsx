import type { Ratio } from "../client";
export type Preset = {
  name: string;
  prompt: string;
  ratio: Ratio;
  video?: boolean;
};
export type LibraryProps = { owner: string; busy: boolean };
export async function archive(
  owner: string,
  source: string,
  prompt: string,
  ratio?: Ratio,
): Promise<string> {
  return source;
}
export function Gallery(_props: {
  video: boolean;
  busy: boolean;
  apply: (item: Preset) => void;
}) {
  return null;
}
export default function Library(_props: LibraryProps) {
  return null;
}
