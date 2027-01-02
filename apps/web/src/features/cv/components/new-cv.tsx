"use client";

import type { RoleOption } from "@jobdash/core";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/ui/button";
import { useToast } from "@/ui/toast";
import { createCv } from "../actions";
import { useCap } from "./cap-line";
import { CvDialog, type CvFields } from "./cv-dialog";

type Props = {
  roles: RoleOption[];
  maxName: number;
  /** For the shell's link, which lands on the page with the dialog open. */
  startOpen: boolean;
};

/** The New CV button and its dialog. A new CV opens at its skills. */
export function NewCv({ roles, maxName, startOpen }: Props) {
  const t = useTranslations("cvs");
  const locale = useLocale();
  const router = useRouter();
  const showToast = useToast();
  const cap = useCap();
  const isFull = cap.text !== undefined;
  const [isOpen, setIsOpen] = useState(startOpen && !isFull);
  const [lastStart, setLastStart] = useState(startOpen);
  if (startOpen !== lastStart) {
    setLastStart(startOpen);
    if (startOpen) setIsOpen(!isFull);
  }

  const create = async (fields: CvFields) => {
    const result = await createCv(fields).catch(() => null);
    if (!result?.ok) return result ? result.message : "errors.unexpected";
    const { id, name, isActive } = result.value;
    if (isActive) showToast(t("nowActive", { name }));
    const address = `/cvs/${id}?start=skills`;
    if (startOpen)
      router.replace(address); // or Back would open the dialog again
    else router.push(address);
    router.refresh(); // the shell names the active CV
    return null;
  };

  return (
    <CvDialog
      title={t("new")}
      nameHelp={t("nameOptional")}
      submit={t("create")}
      trigger={
        <Button variant="ink" className="phone:min-h-10">
          {t("new")}
        </Button>
      }
      {...{ roles, maxName, isOpen }}
      start={{ name: "", language: locale === "it" ? "it" : "en", targetRoleId: null }}
      onOpenChange={(next) => {
        setIsOpen(next && !isFull);
        if (next && isFull) cap.show();
        if (!next && startOpen) router.replace("/cvs", { scroll: false });
      }}
      onSubmit={create}
    />
  );
}
