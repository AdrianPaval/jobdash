import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/components/app-shell";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getTheme } from "@/server/display-settings";
import { getSavedJobs } from "@/server/get-saved-jobs";

export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireSignedIn();
  const [theme, saved] = await Promise.all([getTheme(), getSavedJobs()]);
  return (
    <AppShell theme={theme} waiting={saved?.count ?? 0}>
      {children}
    </AppShell>
  );
}
