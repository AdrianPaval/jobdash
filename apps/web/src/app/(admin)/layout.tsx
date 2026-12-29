import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/components/app-shell";
import { OwnerNav } from "@/features/shell/components/owner-nav";
import { requireOwner } from "@/server/auth/get-auth";
import { getTheme } from "@/server/display-settings";
import { getSavedJobs } from "@/server/get-saved-jobs";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireOwner();
  const [theme, saved] = await Promise.all([getTheme(), getSavedJobs()]);
  return (
    <AppShell theme={theme} waiting={saved?.count ?? 0} user={user}>
      <OwnerNav />
      {children}
    </AppShell>
  );
}
