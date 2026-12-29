"use client";

import type { RoleOption } from "@jobdash/core";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Button } from "@/ui/button";
import { Field, SelectField } from "@/ui/field";
import { SECTION_HEADING } from "@/ui/section-heading";
import { useToast } from "@/ui/toast";
import { createCv } from "../actions";
import { RoleOptions } from "./role-options";

type Props = {
  roles: RoleOption[];
  maxName: number;
  /** Said instead of opening the dialog, when no more fit. */
  capText?: string | undefined;
  /** For the shell's link, which lands on the page with the dialog open. */
  startOpen: boolean;
};

/** The New CV button and its dialog. A new CV opens at its skills. */
export function NewCv({ roles, maxName, capText, startOpen }: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const showToast = useToast();
  const languageHelp = useId();
  const [isOpen, setIsOpen] = useState(startOpen && !capText);
  const [isAtCap, setIsAtCap] = useState(startOpen && !!capText);
  const [lastStart, setLastStart] = useState(startOpen);
  const [isCreating, start] = useTransition();
  const [error, setError] = useState("");

  const open = (next: boolean) => {
    setError("");
    setIsOpen(next && !capText);
    setIsAtCap(next && !!capText);
  };
  if (startOpen !== lastStart) {
    setLastStart(startOpen);
    if (startOpen) open(true);
  }

  const create = (fields: FormData) => {
    const role = fields.get("role");
    setError("");
    start(async () => {
      const result = await createCv({
        name: String(fields.get("name")),
        language: fields.get("language") === "it" ? "it" : "en",
        targetRoleId: role ? Number(role) : null,
      }).catch(() => null);
      if (!result?.ok) {
        setError(t(result ? result.message : "errors.unexpected"));
        return;
      }
      const { id, name, isActive } = result.value;
      if (isActive) showToast(t("cvs.nowActive", { name }));
      const address = `/cvs/${id}?start=skills`;
      if (startOpen)
        router.replace(address); // or Back would open the dialog again
      else router.push(address);
      router.refresh(); // the shell names the active CV
    });
  };

  return (
    <>
      <Dialog.Root
        open={isOpen}
        onOpenChange={(next) => {
          open(next);
          if (!next && startOpen) router.replace("/cvs", { scroll: false });
        }}
      >
        <Dialog.Trigger asChild>
          <Button variant="ink" className="phone:min-h-10">
            {t("cvs.new")}
          </Button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-20 bg-scrim" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed top-1/2 left-1/2 z-20 max-h-[calc(100dvh-28px)] w-[min(460px,calc(100vw-28px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-sheet border border-line bg-sheet p-5"
          >
            <Dialog.Title className={`${SECTION_HEADING} mb-3`}>{t("cvs.new")}</Dialog.Title>
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!isCreating) create(new FormData(event.currentTarget));
              }}
            >
              <Field
                label={t("cvs.name")}
                help={t("cvs.nameOptional")}
                name="name"
                maxLength={maxName}
                autoComplete="off"
              />
              <fieldset aria-describedby={languageHelp}>
                <legend className="font-semibold">{t("cvs.language")}</legend>
                <div className="mt-1 flex flex-wrap gap-x-5">
                  {(["en", "it"] as const).map((language) => (
                    <label key={language} className="flex min-h-10 items-center gap-2">
                      <input
                        type="radio"
                        name="language"
                        value={language}
                        defaultChecked={language === locale}
                        className="size-[18px] accent-button-ink"
                      />
                      {t(language === "en" ? "cvs.english" : "cvs.italian")}
                    </label>
                  ))}
                </div>
                <p id={languageHelp} className="mt-1 text-meta text-mute">
                  {t("cvs.languageHelp")}
                </p>
              </fieldset>
              <SelectField label={t("cvs.role")} help={t("cvs.roleHelp")} name="role">
                <RoleOptions roles={roles} />
              </SelectField>
              <p role="alert" className="font-semibold empty:hidden">
                {error}
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <Dialog.Close asChild>
                  <Button className="phone:min-h-10">{t("cvs.cancel")}</Button>
                </Dialog.Close>
                <Button
                  type="submit"
                  variant="ink"
                  aria-disabled={isCreating}
                  className="phone:min-h-10"
                >
                  {t("cvs.create")}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <p
        role="status"
        className="w-full max-w-[720px] rounded-sheet border border-line bg-sheet px-3.5 py-2 empty:hidden"
      >
        {isAtCap && capText}
      </p>
    </>
  );
}
