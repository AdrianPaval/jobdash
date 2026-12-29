"use client";

import { useRouter } from "next/navigation";
import { useToast } from "@/ui/toast";
import { makeCvActive } from "../actions";

type Texts = { done: string; failed: string };

/** Changes the CV that jobs are matched against, says so, and reads the page again. */
export function useMakeActive() {
  const router = useRouter();
  const showToast = useToast();
  return async (id: string, { done, failed }: Texts) => {
    const result = await makeCvActive({ id }).catch(() => null);
    showToast(result?.ok ? done : failed);
    router.refresh();
  };
}
