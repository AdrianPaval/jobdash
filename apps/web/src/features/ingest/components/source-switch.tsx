"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Toggle } from "@/ui/toggle";
import { switchSource } from "../actions";

type Props = {
  sourceKey: string;
  name: string;
  isOn: boolean;
  /** The id of the text that says why it can't be switched. */
  lockedBy?: string;
};

/** Whether the next runs read a source. */
export function SourceSwitch({ sourceKey, name, isOn, lockedBy }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const [isWorking, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <div>
      <Toggle
        isPressed={isOn}
        aria-label={t("ingest.readDailyOf", { name })}
        aria-disabled={isWorking}
        aria-describedby={lockedBy}
        disabled={lockedBy !== undefined}
        onClick={() => {
          if (isWorking) return;
          setMessage("");
          start(async () => {
            const result = await switchSource({ key: sourceKey, isOn: !isOn }).catch(() => null);
            if (result?.ok) {
              setMessage(t(isOn ? "ingest.isOff" : "ingest.isOn"));
              router.refresh();
            } else setMessage(t(result ? result.message : "errors.unexpected"));
          });
        }}
      >
        {t("ingest.readDaily")}
      </Toggle>
      <p role="status" className="mt-2 text-meta font-semibold empty:hidden">
        {message}
      </p>
    </div>
  );
}
