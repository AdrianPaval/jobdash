"use client";

import { useState } from "react";
import { Button } from "./button";

type Texts = { copy: string; copied: string; copyFailed: string };

/** Something shown once, to copy. */
export function CopyLine({ label, value, texts }: { label: string; value: string; texts: Texts }) {
  const [state, setState] = useState<"copied" | "copyFailed">();
  return (
    <div>
      <p className="font-semibold">{label}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <code className="min-w-0 rounded-control border border-line bg-ground px-3 py-2 [overflow-wrap:anywhere]">
          {value}
        </code>
        <Button
          size="small"
          aria-label={`${texts.copy}: ${label}`}
          onClick={() => {
            navigator.clipboard.writeText(value).then(
              () => {
                setState("copied");
              },
              () => {
                setState("copyFailed");
              },
            );
          }}
        >
          {texts.copy}
        </Button>
        <span role="status" className="text-meta">
          {state && texts[state]}
        </span>
      </div>
    </div>
  );
}
