import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/components/app-shell";
import { BackToAccount } from "@/features/shell/components/back-to-account";
import { requireOwner } from "@/server/auth/get-auth";
import { getSavedJobs } from "@/server/get-saved-jobs";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireOwner();
  const saved = await getSavedJobs();
  return (
    <AppShell waiting={saved?.count ?? 0} user={user}>
      <BackToAccount />
      {children}
    </AppShell>
  );
}
