"use client";

import type { Cv, RoleOption } from "@jobdash/core";
import * as Dialog from "@radix-ui/react-dialog";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition, type ReactNode } from "react";
import type { Refusal } from "@/server/define-action";
import { Button } from "@/ui/button";
import { Field, SelectField } from "@/ui/field";
import { SECTION_HEADING } from "@/ui/section-heading";
import { RoleOptions } from "./role-options";

export type CvFields = { name: string; language: "en" | "it"; targetRoleId: number | null };

type Props = {
  title: string;
  about?: string;
  nameHelp: string;
  submit: string;
  trigger: ReactNode;
  roles: RoleOption[];
  maxName: number;
  /** What the fields start with. */
  start: CvFields & { role?: Cv["role"] };
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Answers with what went wrong, if anything did. */
  onSubmit: (fields: CvFields) => Promise<Refusal | "cvs.copyUnsaved" | null>;
};

/** What a CV starts with: its name, language and target role. For a new one and for a copy. */
export function CvDialog(props: Props) {
  const { title, about, start, isOpen, onOpenChange, onSubmit } = props;
  const t = useTranslations();
  const languageHelp = useId();
  const aboutId = useId();
  const [isBusy, startWork] = useTransition();
  const [error, setError] = useState("");

  const submit = (fields: FormData) => {
    const role = fields.get("role");
    setError("");
    startWork(async () => {
      const problem = await onSubmit({
        name: String(fields.get("name")).trim(),
        language: fields.get("language") === "it" ? "it" : "en",
        targetRoleId: role ? Number(role) : null,
      });
      if (problem) setError(t(problem));
    });
  };
  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(next) => {
        setError("");
        onOpenChange(next);
      }}
    >
      <Dialog.Trigger asChild>{props.trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-scrim" />
        <Dialog.Content
          aria-describedby={about === undefined ? undefined : aboutId}
          className="fixed top-1/2 left-1/2 z-20 max-h-[calc(100dvh-28px)] w-[min(460px,calc(100vw-28px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-sheet border border-line bg-sheet p-5"
        >
          <Dialog.Title className={SECTION_HEADING}>{title}</Dialog.Title>
          {about !== undefined && (
            <p id={aboutId} className="mt-1 text-meta text-mute">
              {about}
            </p>
          )}
          <form
            className="mt-3 flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              if (!isBusy) submit(new FormData(event.currentTarget));
            }}
          >
            <Field
              label={t("cvs.name")}
              help={props.nameHelp}
              name="name"
              defaultValue={start.name}
              maxLength={props.maxName}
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
                      defaultChecked={language === start.language}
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
            <SelectField
              label={t("cvs.role")}
              help={t("cvs.roleHelp")}
              name="role"
              defaultValue={start.targetRoleId ?? ""}
            >
              <RoleOptions
                roles={props.roles}
                current={{ targetRoleId: start.targetRoleId, role: start.role ?? null }}
              />
            </SelectField>
            <p role="alert" className="font-semibold empty:hidden">
              {error}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Dialog.Close asChild>
                <Button className="phone:min-h-10">{t("cvs.cancel")}</Button>
              </Dialog.Close>
              <Button type="submit" variant="ink" aria-disabled={isBusy} className="phone:min-h-10">
                {props.submit}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
