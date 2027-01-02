"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Switch } from "@/ui/switch";
import { switchAiOff, switchAiOn } from "../actions";

/** Whether the app may make any AI call. */
export function AiSwitch({ isOn }: { isOn: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [isWorking, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <div className="-mx-1">
      <Switch
        isOn={isOn}
        on={t("ai.on")}
        off={t("ai.off")}
        aria-disabled={isWorking}
        onClick={() => {
          if (isWorking) return;
          setMessage("");
          start(async () => {
            const result = await (isOn ? switchAiOff(undefined) : switchAiOn(undefined)).catch(
              () => null,
            );
            if (result?.ok) {
              setMessage(t(isOn ? "ai.isOff" : "ai.isOn"));
              router.refresh();
            } else setMessage(t(result ? result.message : "errors.unexpected"));
          });
        }}
      >
        <span className="font-semibold">{t("ai.ai")}</span>
      </Switch>
      <p role="status" className="mt-1 px-1 font-semibold empty:hidden">
        {message}
      </p>
    </div>
  );
}
