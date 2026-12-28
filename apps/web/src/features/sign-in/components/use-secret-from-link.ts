import { useEffect, useEffectEvent } from "react";

/**
 * Hands over what a link carries after its `#`, and takes it out of the address bar and the history.
 * That part of an address never reaches a server (ADR 0021).
 */
export function useSecretFromLink(onSecret: (secret: string) => void) {
  const read = useEffectEvent(() => {
    const secret = window.location.hash.slice(1);
    if (!secret) return;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    onSecret(secret);
  });
  useEffect(() => {
    const onHashChange = () => {
      read();
    };
    onHashChange();
    // A second link, opened in the same tab, doesn't load the page again.
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
}
