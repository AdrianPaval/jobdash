import type { ReactNode } from "react";
import { PublicShell } from "@/features/shell/components/app-shell";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
