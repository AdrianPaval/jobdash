import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/components/app-shell";
import { KeepSession } from "@/features/sign-in/components/keep-session";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getSavedJobs } from "@/server/get-saved-jobs";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireSignedIn();
  const saved = await getSavedJobs();
  return (
    <AppShell waiting={saved?.count ?? 0} user={user}>
      {/* The owner's session ends after 12 hours, however active they are (ADR 0021). */}
      {user.role !== "admin" && <KeepSession />}
      {children}
    </AppShell>
  );
}
