"use client";

import { useEffect } from "react";
import { authClient } from "./auth-client";

/**
 * Lets a session of 7 days start again with each visit. A page can't renew the cookie, so the browser
 * asks; the server writes at most once a day.
 */
export function KeepSession() {
  useEffect(() => {
    const renew = () => {
      // If it fails, the next visit asks again.
      if (document.visibilityState === "visible") authClient.getSession().catch(() => null);
    };
    renew();
    document.addEventListener("visibilitychange", renew);
    return () => document.removeEventListener("visibilitychange", renew);
  }, []);
  return null;
}
