import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/components/app-shell";
import { requireOwner } from "@/server/auth/get-auth";
import { getTheme } from "@/server/display-settings";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireOwner();
  return <AppShell theme={await getTheme()}>{children}</AppShell>;
}
