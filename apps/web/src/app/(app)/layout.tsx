import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/components/app-shell";
import { KeepSession } from "@/features/sign-in/components/keep-session";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getTheme } from "@/server/display-settings";
import { getSavedJobs } from "@/server/get-saved-jobs";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { role } = await requireSignedIn();
  const [theme, saved] = await Promise.all([getTheme(), getSavedJobs()]);
  return (
    <AppShell theme={theme} waiting={saved?.count ?? 0} showsAccount={role === "user"}>
      {/* The owner's session ends after 12 hours, however active they are (ADR 0021). */}
      {role !== "admin" && <KeepSession />}
      {children}
    </AppShell>
  );
}
