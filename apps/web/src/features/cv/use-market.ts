"use client";

import type { MarketFit, Scope } from "@jobdash/core";
import { FIT_SKILLS } from "@jobdash/core/fit";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ActionResult } from "@/server/define-action";

export type ReadMarket = (input: { id: string; scope: Scope }) => Promise<ActionResult<MarketFit>>;

/** What the market asks for: the share of jobs, and the place in the order of demand. */
export type Asked = ReadonlyMap<number, { share: number; rank: number; isCounted: boolean }>;

type Start = { id: string; market: MarketFit; scope: Scope; read: ReadMarket };

/** The market of the CV's target role in one scope, read again when either of the two changes. */
export function useMarket({ id, market: first, scope: firstScope, read }: Start) {
  const [market, setMarket] = useState(first);
  const [scope, setScope] = useState(firstScope);
  const [state, setState] = useState<"ready" | "loading" | "failed">("ready");
  const wanted = useRef(firstScope);
  const questions = useRef(0);
  useEffect(
    () => () => {
      questions.current = Infinity;
    },
    [],
  );

  /** An answer that comes after a newer question is dropped. */
  const load = useCallback(async () => {
    const question = ++questions.current;
    setState("loading");
    const answer = await read({ id, scope: wanted.current }).catch(() => null);
    if (question !== questions.current) return;
    if (answer?.ok) setMarket(answer.value);
    setState(answer?.ok ? "ready" : "failed");
  }, [id, read]);

  const asked = useMemo(
    (): Asked | null =>
      market.status === "ok"
        ? new Map(
            market.skills.map(({ id: skillId, share }, index) => [
              skillId,
              { share, rank: index + 1, isCounted: index < FIT_SKILLS },
            ]),
          )
        : null,
    [market],
  );

  return {
    market,
    asked,
    scope,
    state,
    /** After a new role is saved, or to try again. */
    load,
    changeScope: (next: Scope) => {
      wanted.current = next;
      setScope(next);
      void load();
    },
    /** A role was picked and isn't saved yet: what shows is about the old one. */
    expectNewRole: () => {
      questions.current++;
      setState("loading");
    },
  };
}
