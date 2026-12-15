import type { ReactNode } from "react";
export type MemberAccess = {
  balance: number;
  owner: string;
  videos: number;
  token: () => Promise<string>;
  refresh: () => Promise<void>;
  controls: (busy: boolean) => ReactNode;
};
export type GateProps = { children: (access?: MemberAccess) => ReactNode };
