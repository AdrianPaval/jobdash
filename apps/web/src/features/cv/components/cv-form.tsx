"use client";

import type { Cv, CvLimits, CvSkill, RoleOption, SkillOption } from "@jobdash/core";
import type { CvChanges } from "@jobdash/core/schemas";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { formatClock } from "@/i18n/format-date";
import type { ActionResult } from "@/server/define-action";
import { Field, SelectField } from "@/ui/field";
import { SECTION_HEADING } from "@/ui/section-heading";
import type { SaveStatus } from "../autosave";
import { RoleOptions } from "./role-options";
import { SkillPicker } from "./skill-picker";
import { SkillRow } from "./skill-row";
import { useAutosave } from "./use-autosave";

type Props = {
  cv: Cv;
  skills: SkillOption[];
  roles: RoleOption[];
  limits: CvLimits;
  save: (changes: CvChanges) => Promise<ActionResult<void>>;
  /** For a CV that was just made. */
  startWithSkills?: boolean;
};

const SHEET = "rounded-sheet border border-line bg-sheet px-4 py-4 md:px-[26px] md:py-5";

/** A CV's settings and skills. It saves by itself, and only what changed. */
export function CvForm({ cv, skills: options, roles, limits, save, startWithSkills }: Props) {
  const t = useTranslations("cvs");
  const { status, edit, saveNow } = useAutosave({
    id: cv.id,
    save,
    leaveQuestion: t("leaveUnsaved"),
  });
  const [hasName, setHasName] = useState(true);
  const nameBefore = useRef(cv.name);
  const [language, setLanguage] = useState(cv.language);
  const [skills, setSkills] = useState(cv.skills);
  const [lastRemoved, setLastRemoved] = useState("");
  const list = useRef<HTMLDivElement>(null);

  const onCv = useMemo(() => new Set(skills.map(({ skillId }) => skillId)), [skills]);
  const sorted = skills.toSorted((a, b) => a.label[language].localeCompare(b.label[language]));
  const groups = [
    { title: t("skillsOnly"), rows: sorted.filter((one) => !one.isLanguage) },
    { title: t("languages"), rows: sorted.filter((one) => one.isLanguage) },
  ].filter(({ rows }) => rows.length > 0);
  const inOrder = groups.flatMap(({ rows }) => rows);
  const isFull = skills.length >= limits.skills;

  const change = (skill: CvSkill) => {
    const { skillId, years, level } = skill;
    setSkills((all) => all.map((one) => (one.skillId === skillId ? skill : one)));
    edit({ skills: new Map([[skillId, { skillId, years, level }]]) });
  };
  const add = (skillId: number) => {
    const option = options.find(({ id }) => id === skillId);
    if (!option) return;
    const { label, isLanguage } = option;
    const added = { skillId, years: null, level: null };
    setSkills((all) => [...all, { ...added, label, isLanguage, isRetired: false }]);
    setLastRemoved("");
    edit({ skills: new Map([[skillId, added]]) });
  };
  const remove = ({ skillId, label }: CvSkill) => {
    const index = inOrder.findIndex((one) => one.skillId === skillId);
    const next = inOrder[index + 1] ?? inOrder[index - 1];
    // The button that had the focus goes away: on to the next one, or back to the picker.
    const target = next ? `[data-remove="${next.skillId}"]` : "[role=combobox]";
    setSkills((all) => all.filter((one) => one.skillId !== skillId));
    setLastRemoved(label[language]);
    edit({ skills: new Map([[skillId, null]]) });
    list.current?.querySelector<HTMLElement>(target)?.focus();
  };

  return (
    <div
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) saveNow();
      }}
    >
      <Status status={status} />
      <p className="mb-3.5 text-meta text-mute">{t("matchingOnly")}</p>
      <section className={`${SHEET} mb-3.5`}>
        <h2 className={`${SECTION_HEADING} mb-3`}>{t("settings")}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Field
              label={t("name")}
              help={t("namePrivate")}
              error={hasName ? undefined : t("nameNeeded")}
              defaultValue={cv.name}
              maxLength={limits.name}
              autoComplete="off"
              onFocus={({ target }) => {
                nameBefore.current = target.value.trim() || nameBefore.current;
              }}
              onChange={({ target }) => {
                const name = target.value.trim();
                setHasName(name !== "");
                // Deleting it letter by letter must not leave the last letter.
                edit({ name: name || nameBefore.current });
              }}
            />
          </div>
          <SelectField
            label={t("language")}
            help={t("languageNote")}
            value={language}
            onChange={({ target }) => {
              const chosen = target.value === "it" ? "it" : "en";
              setLanguage(chosen);
              edit({ language: chosen });
            }}
          >
            <option value="en">{t("english")}</option>
            <option value="it">{t("italian")}</option>
          </SelectField>
          <SelectField
            label={t("role")}
            help={t("roleHelp")}
            defaultValue={cv.targetRoleId ?? ""}
            onChange={({ target }) => {
              edit({ targetRoleId: target.value ? Number(target.value) : null });
            }}
          >
            <RoleOptions roles={roles} current={cv} />
          </SelectField>
        </div>
      </section>
      <section className={SHEET}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className={SECTION_HEADING}>{t("skills")}</h2>
          <p className="text-meta text-mute">
            {t("skillsOf", { count: skills.length, max: limits.skills })}
          </p>
        </div>
        <div ref={list}>
          <SkillPicker
            options={options}
            language={language}
            onCv={onCv}
            onAdd={add}
            isFull={isFull}
            autoFocus={startWithSkills ?? false}
          />
          {isFull && <p className="mt-1.5 font-semibold">{t("skillsFull")}</p>}
          <p role="status" className="sr-only">
            {lastRemoved && t("removed", { skill: lastRemoved })}
          </p>
          {skills.length === 0 && <p className="mt-3.5 text-mute">{t("noSkills")}</p>}
          {groups.map(({ title, rows }) => (
            <div key={title} className="mt-4">
              <h3 className="border-b border-line pb-1 text-label font-semibold text-mute">
                {title}
              </h3>
              <ul>
                {rows.map((skill) => (
                  <SkillRow
                    key={skill.skillId}
                    skill={skill}
                    name={skill.label[language]}
                    limits={limits}
                    onChange={change}
                    onRemove={() => {
                      remove(skill);
                    }}
                  />
                ))}
              </ul>
            </div>
          ))}
          {skills.some(({ isLanguage }) => !isLanguage) && (
            <p className="mt-2.5 text-meta text-mute">{t("yearsHelp", { max: limits.years })}</p>
          )}
        </div>
      </section>
      {/* Lets the picker move to the top of a phone's screen, above the keyboard. */}
      <div aria-hidden className="phone:h-[60dvh]" />
    </div>
  );
}

function Status({ status }: { status: SaveStatus }) {
  const t = useTranslations();
  const locale = useLocale();
  const isWrong = status.is === "retrying" || status.is === "refused";
  const describe = () => {
    switch (status.is) {
      case "saved":
        return t("cvs.saved", { time: formatClock(status.at, locale) });
      case "refused":
        return t("cvs.refused", { reason: t(status.reason) });
      default:
        return t(`cvs.${status.is}`);
    }
  };
  const text = describe();
  return (
    <div className="mb-1.5 min-h-5 text-meta">
      {!isWrong && <p className="text-mute">{text}</p>}
      {/* Read out only when something is wrong: a save after every change would be noise. */}
      <p role="status" className="font-semibold empty:hidden">
        {isWrong && text}
      </p>
    </div>
  );
}
