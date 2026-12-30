import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/components/app-shell";
import { OwnerNav } from "@/features/shell/components/owner-nav";
import { requireOwner } from "@/server/auth/get-auth";
import { getSavedJobs } from "@/server/get-saved-jobs";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireOwner();
  const saved = await getSavedJobs();
  return (
    <AppShell waiting={saved?.count ?? 0} user={user}>
      <OwnerNav />
      {children}
    </AppShell>
  );
}
