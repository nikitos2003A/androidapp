import type { MemberAccess } from "./accessTypes";
export type MovieProps = {
  access: MemberAccess;
  busy: boolean;
  setBusy: (value: boolean) => void;
};
export default function Movie(_props: MovieProps) {
  return null;
}
