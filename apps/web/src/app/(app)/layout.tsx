import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/components/app-shell";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getTheme } from "@/server/preferences";

export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireSignedIn();
  return <AppShell theme={await getTheme()}>{children}</AppShell>;
}
