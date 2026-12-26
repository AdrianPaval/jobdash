import type { ReactNode } from "react";
import { requireSignedIn } from "@/server/auth/get-auth";

export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireSignedIn();
  return children;
}
