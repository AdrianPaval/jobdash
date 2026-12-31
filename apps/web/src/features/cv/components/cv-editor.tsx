"use client";

import type { Cv, CvLimits, RoleOption, SavedCv, SkillOption } from "@jobdash/core";
import type { CvChanges } from "@jobdash/core/schemas";
import { useTranslations } from "next-intl";
import { useCallback, useId, useState, type ReactNode } from "react";
import type { ActionResult } from "@/server/define-action";
import { CvDetails, CvDetailsSheet } from "./cv-details";
import { CvSettings, type Settings } from "./cv-settings";
import { CvSkills } from "./cv-skills";
import { LetterPage, type LetterWords, type PageText, type TextField } from "./letter-page";
import { SaveStatus } from "./save-status";
import { useAutosave } from "./use-autosave";

type Props = {
  cv: Cv;
  skills: SkillOption[];
  roles: RoleOption[];
  limits: CvLimits;
  /** The template's own words, in each language a CV can have. */
  words: Record<"en" | "it", LetterWords>;
  save: (changes: CvChanges) => Promise<ActionResult<SavedCv>>;
  /** For a CV that was just made. */
  startWithSkills?: boolean;
  /** The page's title and what goes with it. */
  children?: ReactNode;
};

/** A CV: its page to write on, with its settings and skills beside it. It saves by itself. */
export function CvEditor(props: Props) {
  const { cv, skills: options, roles, limits, words, save, startWithSkills = false } = props;
  const t = useTranslations("cvs");
  const [settings, setSettings] = useState<Settings>(cv);
  const [skills, setSkills] = useState(cv.skills);
  const [text, setText] = useState(() => textOf(cv));
  const [focused, setFocused] = useState<TextField | null>(null);
  const [isEmailWrong, setIsEmailWrong] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(startWithSkills);
  /** Until the text is touched. Later, a turned tablet must not take the focus out of it. */
  const [isNew, setIsNew] = useState(startWithSkills);
  const emailErrorId = useId();
  const { status, edit, hold, saveNow } = useAutosave({
    id: cv.id,
    save,
    leaveQuestion: t("leaveUnsaved"),
    onNewHeadline: useCallback((headline: string | null) => {
      setText((now) => ({ ...now, headline: headline ?? "" }));
    }, []),
  });

  const isAddress = (email: string) => {
    const trimmed = email.trim();
    return trimmed === "" || new RegExp(limits.email).test(trimmed);
  };
  const write = (field: TextField, value: string) => {
    setText((now) => ({ ...now, [field]: value }));
    if (field === "email") {
      // The server refuses half an address, and with it all that is saved beside it.
      const isWhole = isAddress(value);
      hold(!isWhole);
      if (!isWhole) return;
      setIsEmailWrong(false);
    }
    edit({ text: { [field]: value } });
  };
  const onFocus = (field: TextField | null) => {
    setFocused(field);
    setIsNew(false);
    if (field === null) setIsEmailWrong(!isAddress(text.email));
  };

  const details = (
    <>
      <div>
        <CvSettings
          cv={cv}
          settings={settings}
          roles={roles}
          limits={limits}
          onChange={(changes) => {
            setSettings((now) => ({ ...now, ...changes }));
            const { language, targetRoleId } = changes;
            if (language !== undefined) edit({ language });
            if (targetRoleId !== undefined) edit({ targetRoleId });
          }}
          onName={(name) => {
            edit({ name });
          }}
        />
      </div>
      {/* The market-fit card goes here (issue #20). */}
      <CvSkills
        skills={skills}
        options={options}
        language={settings.language}
        limits={limits}
        setSkills={setSkills}
        onEdit={(changed) => {
          edit({ skills: changed });
        }}
        autoFocus={isNew}
      />
    </>
  );
  const length = focused ? text[focused].length : 0;
  const max = focused ? limits.text[focused] : Infinity;
  const counter = length >= max * 0.8 && t("counter", { count: length, max });

  return (
    <div
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) saveNow();
      }}
      className="lg:-mr-[calc(24px+env(safe-area-inset-right))] lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_400px]"
    >
      <div className="min-w-0">
        {props.children}
        {/* High enough for two lines, so that the page under it stays where it is. */}
        <div className="top-0 z-10 flex max-w-[780px] flex-wrap items-center gap-x-4 bg-ground py-1.5 md:sticky md:min-h-14">
          <SaveStatus status={status} />
          <div className="min-w-0 flex-1 text-meta">
            {focused && (
              <p className="handheld:hidden">
                {t(`text.${focused}`)}
                {counter && length < max && <span className="text-mute"> · {counter}</span>}
              </p>
            )}
            {/* The keys stop working at the limit, without a sound. */}
            <p role="status" className="font-bold empty:hidden handheld:hidden">
              {length >= max && counter}
            </p>
            <p id={emailErrorId} role="status" className="font-semibold empty:hidden">
              {isEmailWrong && t("emailWrong")}
            </p>
          </div>
          <CvDetailsSheet isOpen={isSheetOpen} onOpenChange={setIsSheetOpen}>
            {details}
          </CvDetailsSheet>
        </div>
        {cv.content ? (
          <>
            <p className="hidden text-meta text-mute handheld:block">{t("phoneNote")}</p>
            <div className="handheld:hidden">
              <LetterPage
                text={text}
                skills={skills}
                language={settings.language}
                words={words[settings.language]}
                limits={limits}
                onChange={write}
                onFocus={onFocus}
                emailErrorId={isEmailWrong ? emailErrorId : undefined}
              />
            </div>
          </>
        ) : (
          <p className="max-w-[780px]">{t("unreadable")}</p>
        )}
      </div>
      <CvDetails>{details}</CvDetails>
      {/* Lets the picker move to the top of a phone's screen, above the keyboard. */}
      <div aria-hidden className="phone:h-[60dvh] lg:hidden" />
    </div>
  );
}

const textOf = ({ content }: Cv): PageText => ({
  fullName: content?.basics.fullName ?? "",
  headline: content?.basics.headline ?? "",
  email: content?.basics.email ?? "",
  phone: content?.basics.phone ?? "",
  city: content?.basics.location.city ?? "",
  summary: content?.summary ?? "",
});
