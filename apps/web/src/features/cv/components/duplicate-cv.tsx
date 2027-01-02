"use client";

import type { Cv, RoleOption } from "@jobdash/core";
import { Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/ui/button";
import { useToast } from "@/ui/toast";
import { duplicateCv } from "../actions";
import { useCap } from "./cap-line";
import { CvDialog, type CvFields } from "./cv-dialog";
import { useMakeActive } from "./use-make-active";

type Props = {
  cv: Pick<Cv, "id" | "name" | "language" | "targetRoleId" | "role">;
  roles: RoleOption[];
  maxName: number;
  /** Its text can't be read, so neither can it be copied. */
  isDamaged?: boolean;
  /** Saves what is still unsaved on the page. False when that doesn't work. */
  saveFirst?: () => Promise<boolean>;
  className?: string;
  /** Only its icon, while the `@container` it is in has no room for the word. */
  isCompact?: boolean;
};

/** The Duplicate button and its dialog. The copy opens, and isn't active unless it is the only one. */
export function DuplicateCv(props: Props) {
  const {
    cv,
    roles,
    maxName,
    isDamaged = false,
    isCompact = false,
    saveFirst,
    className = "",
  } = props;
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const makeActive = useMakeActive();
  const cap = useCap();
  const [isOpen, setIsOpen] = useState(false);
  const suffix = ` ${t("cvs.copySuffix")}`;
  const copyName = cv.name.slice(0, maxName - suffix.length).trimEnd() + suffix;

  const duplicate = async ({ name, ...fields }: CvFields) => {
    if (saveFirst && !(await saveFirst())) return "cvs.copyUnsaved";
    const copy = { ...fields, id: cv.id, name: name || copyName };
    const result = await duplicateCv(copy).catch(() => null);
    if (!result?.ok) return result ? result.message : "errors.unexpected";
    const { id, isActive, ...made } = result.value;
    if (isActive) showToast(t("cvs.nowActive", made));
    else
      showToast(t("cvs.copied", made), {
        label: t("cvs.makeActive"),
        run: () =>
          void makeActive(id, {
            done: t("cvs.nowActive", made),
            failed: t("errors.unexpected"),
          }),
      });
    router.push(`/cvs/${id}`);
    router.refresh(); // the count, and the shell's list
    return null;
  };

  const look = { size: "small", className: `phone:min-h-10 ${className}` } as const;
  const label = (
    <>
      <Copy aria-hidden size={16} />
      <span className={isCompact ? "@max-[45rem]:sr-only" : undefined}>{t("cvs.duplicate")}</span>
      <span className="sr-only">: {cv.name}</span>
    </>
  );
  if (isDamaged)
    return (
      <Button {...look} disabled title={t("cvs.copyDamaged")}>
        {label}
        <span className="sr-only">. {t("cvs.copyDamaged")}</span>
      </Button>
    );
  return (
    <CvDialog
      title={t("cvs.duplicateTitle")}
      about={t("cvs.duplicateAbout")}
      nameHelp={t("cvs.namePrivate")}
      submit={t("cvs.duplicate")}
      trigger={
        <Button {...look} title={isCompact ? t("cvs.duplicate") : undefined}>
          {label}
        </Button>
      }
      {...{ roles, maxName, isOpen }}
      start={{ ...cv, name: copyName }}
      onOpenChange={(next) => {
        const isFull = cap.text !== undefined;
        setIsOpen(next && !isFull);
        if (next && isFull) cap.show();
      }}
      onSubmit={duplicate}
    />
  );
}
