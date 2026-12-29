"use client";

import { useSecretFromLink } from "./use-secret-from-link";

/** For a page that has no use for what its link carries, but mustn't leave it in the address bar. */
export function ForgetSecret() {
  useSecretFromLink(() => undefined);
  return null;
}
