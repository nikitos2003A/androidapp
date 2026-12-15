import type { GateProps } from "./accessTypes";
export default function Access({ children }: GateProps) {
  return <>{children()}</>;
}
