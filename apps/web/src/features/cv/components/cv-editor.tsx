"use client";

import type {
  Cv,
  CvLimits,
  CvSkill,
  MarketFit as Market,
  RoleOption,
  SavedCv,
  Scope,
  SkillOption,
} from "@jobdash/core";
import type { CvChanges, CvText } from "@jobdash/core/schemas";
import { suggestYears, usesOf } from "@jobdash/core/years";
import { ArrowDown, CircleAlert, FileDown } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { SaveStatus } from "@/features/autosave/save-status";
import type { ActionResult } from "@/server/define-action";
import { Button } from "@/ui/button";
import { SelectField } from "@/ui/field";
import {
  isWaiting,
  keepTags,
  readUrl,
  SECTIONS,
  thisMonth,
  toSaved,
  toSavedLinks,
} from "../entries";
import { findChecks, type Check } from "../checks";
import { printCv } from "../print-cv";
import { printSkills, printTags } from "../print-skills";
import { listsOf, textOf, type Lists } from "../read-cv";
import { useMarket, type ReadMarket } from "../use-market";
import { CV_DETAILS, CvDetails, CvDetailsSheet } from "./cv-details";
import { CvSettings, type Settings } from "./cv-settings";
import { CvSkills } from "./cv-skills";
import { DuplicateCv } from "./duplicate-cv";
import { Entries } from "./entries";
import { FieldReport, type FocusedField } from "./field-report";
import { PaperPage, type PrintWords, type TextField } from "./paper-page";
import { Links } from "./links";
import { MarketFit } from "./market-fit";
import { ProofSheet } from "./proof-sheet";
import { ReadingPage } from "./reading-page";
import { RoleOptions } from "./role-options";
import { TranslateNotice } from "./translate-notice";
import { useAutosave } from "./use-autosave";

type Props = {
  cv: Cv;
  skills: SkillOption[];
  roles: RoleOption[];
  limits: CvLimits;
  /** The template's own words, in each language a CV can have. */
  words: Record<"en" | "it", PrintWords>;
  save: (changes: CvChanges) => Promise<ActionResult<SavedCv>>;
  /** What the jobs of the target role ask for, in the scope that the user looks at. */
  market: Market;
  scope: Scope;
  readMarket: ReadMarket;
  /** For a CV that was just made. */
  startWithSkills?: boolean;
  /** In place of the page, when the CV can't be read. */
  repair?: ReactNode;
  /** The page's title and what goes with it. */
  children?: ReactNode;
};

/** The sections whose entries say which skills were used. */
const TAGGED = ["experience", "projects"] as const;
const idsOf = (skills: CvSkill[]) => new Set(skills.map(({ skillId }) => skillId));

/** A CV: its page to write on, with its settings and skills beside it. It saves by itself. */
export function CvEditor(props: Props) {
  const { cv, skills: options, roles, limits, words, save, startWithSkills = false } = props;
  const t = useTranslations("cvs");
  const [settings, setSettings] = useState<Settings>({
    ...cv,
    privacyConsent: cv.content?.privacyConsent ?? null,
  });
  const [skills, setSkills] = useState(cv.skills);
  const [text, setText] = useState(() => textOf(cv));
  const [focused, setFocused] = useState<FocusedField | null>(null);
  const [lists, setLists] = useState(() => listsOf(cv));
  /** The entry that is worked on, or the links. */
  const [selected, setSelected] = useState<string | null>(null);
  /** The ID of the field that has the focus. */
  const [focusedId, setFocusedId] = useState("");
  const lastChecked = useRef("");
  const [isTyping, setIsTyping] = useState(false);
  const [isEmailWrong, setIsEmailWrong] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(startWithSkills);
  /** Until the text is touched. Later, a turned tablet must not take the focus out of it. */
  const [isNew, setIsNew] = useState(startWithSkills);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  /** The one that was pressed: a phone has its own, in another place. */
  const exportButton = useRef<HTMLButtonElement>(null);
  const emailErrorId = useId();
  const { load, expectNewRole, asked, ...market } = useMarket({
    ...{ id: cv.id, market: props.market, scope: props.scope, read: props.readMarket },
  });
  const { status, edit, hold, flush, saveNow } = useAutosave({
    id: cv.id,
    save,
    leaveQuestion: t("leaveUnsaved"),
    onNewHeadline: useCallback((headline: string | null) => {
      setText((now) => ({ ...now, headline: headline ?? "" }));
    }, []),
    onNewRole: useCallback(() => void load(), [load]),
    onTranslating: useCallback(() => {
      setIsTranslating(true);
    }, []),
  });

  const describe = (one: Check) =>
    one.section === "basics" ? t(`check.${one.part}`) : t(`check.${one.section}.${one.part}`);
  const isAddress = (email: string) => {
    const trimmed = email.trim();
    return trimmed === "" || new RegExp(limits.email).test(trimmed);
  };
  const hasWaiting = ({ links, ...entries }: Lists) =>
    links.some(({ urlText }) => readUrl(urlText, limits.link.url) === undefined) ||
    SECTIONS.some((section) =>
      entries[section].some((entry) => isWaiting(entry, limits.entry.url)),
    );
  const write = (field: TextField, value: string) => {
    setText((now) => ({ ...now, [field]: value }));
    if (field === "email") {
      // The server refuses half an address, and with it all that is saved beside it.
      const isWhole = isAddress(value);
      hold(!isWhole || hasWaiting(lists));
      if (!isWhole) return;
      setIsEmailWrong(false);
    }
    edit({ text: { [field]: value } });
  };
  const onFocus = useCallback((field: FocusedField | null) => {
    setFocused(field);
    setIsNew(false);
  }, []);

  // Undo can come late: after more changes, or when this page has been left.
  const latest = useRef(lists);
  const isHere = useRef(true);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  const change = (changes: Partial<Lists>, saved: CvText) => {
    const next = { ...latest.current, ...changes };
    latest.current = next;
    setLists(next);
    hold(hasWaiting(next) || !isAddress(text.email));
    edit({ text: saved });
    if (!isHere.current) void flush().then(() => window.location.assign(`/cvs/${cv.id}`));
  };

  const onCv = useMemo(() => idsOf(skills), [skills]);
  const latestSkills = useRef(skills);
  const changeSkills = (next: CvSkill[]) => {
    latestSkills.current = next;
    setSkills(next);
  };
  const addSkill = (skillId: number) => {
    const option = options.find(({ id }) => id === skillId);
    if (!option || latestSkills.current.some((one) => one.skillId === skillId)) return;
    const { label, category, isLanguage } = option;
    const added = { skillId, years: null, level: null };
    changeSkills([
      ...latestSkills.current,
      { ...added, label, category, isLanguage, isRetired: false },
    ]);
    edit({ skills: new Map([[skillId, added]]) });
  };
  const changeSkill = (skill: CvSkill) => {
    const { skillId, years, level } = skill;
    changeSkills(latestSkills.current.map((one) => (one.skillId === skillId ? skill : one)));
    edit({ skills: new Map([[skillId, { skillId, years, level }]]) });
  };
  /** Takes its tags along. */
  const removeSkill = (skillId: number) => {
    changeSkills(latestSkills.current.filter((one) => one.skillId !== skillId));
    edit({ skills: new Map([[skillId, null]]) });
    for (const section of TAGGED) {
      const entries = keepTags(latest.current[section], idsOf(latestSkills.current));
      if (entries !== latest.current[section])
        change({ [section]: entries }, { [section]: toSaved(section, entries) });
    }
  };
  const usageOf = (skillId: number) => ({
    ...usesOf(lists, skillId),
    suggested: suggestYears(
      lists.experience.map(({ dates, skillIds }) => ({ ...dates, skillIds })),
      skillId,
      { today: thisMonth(), max: limits.years },
    ),
  });
  const changeSettings = (changes: Partial<Settings>) => {
    setSettings((now) => ({ ...now, ...changes }));
    const { language, targetRoleId, template, templateOptions, privacyConsent } = changes;
    if (language !== undefined) edit({ language });
    if (targetRoleId !== undefined) {
      expectNewRole();
      edit({ targetRoleId });
    }
    if (template !== undefined) edit({ template });
    if (templateOptions) edit({ templateOptions });
    if (typeof privacyConsent === "boolean") edit({ text: { privacyConsent } });
  };

  const details = (
    <>
      <div>
        <CvSettings
          cv={cv}
          settings={settings}
          roles={roles}
          limits={limits}
          onChange={changeSettings}
          onName={(name) => {
            edit({ name });
          }}
        />
      </div>
      <MarketFit
        {...market}
        onCv={onCv}
        onRetry={() => void load()}
        rolePicker={
          <SelectField
            label={t("fit.pickRole")}
            value={settings.targetRoleId ?? ""}
            onChange={({ target }) => {
              changeSettings({ targetRoleId: target.value ? Number(target.value) : null });
            }}
          >
            <RoleOptions roles={roles} current={cv} />
          </SelectField>
        }
      />
      <CvSkills
        skills={skills}
        onCv={onCv}
        asked={asked}
        usageOf={cv.content && usageOf}
        options={options}
        language={settings.language}
        limits={limits}
        onAdd={addSkill}
        onChange={changeSkill}
        onRemove={removeSkill}
        autoFocus={isNew}
      />
    </>
  );
  const checks = cv.content ? findChecks(text, lists) : [];
  const check = checks.find(({ fieldId }) => fieldId === focusedId);
  /** Goes to the one after the last it went to, and round again. */
  const showNextCheck = () => {
    const last = checks.findIndex(({ fieldId }) => fieldId === lastChecked.current);
    showCheck(checks[(last + 1) % checks.length]);
  };
  const showCheck = (next: Check | undefined) => {
    if (!next) return;
    lastChecked.current = next.fieldId;
    // A date is in its entry's tray, which has to open first.
    if (next.section !== "basics") {
      const key = `${next.section}-${next.entry}`;
      flushSync(() => {
        setSelected(key);
      });
    }
    const field = document.getElementById(next.fieldId);
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  };
  const { language, template, templateOptions } = settings;
  const printed = printSkills(skills, {
    ...{ language, asked, words: words[language] },
    hasYears: templateOptions.skillYears,
  });
  const tagsOf = templateOptions.techLine
    ? (tags: number[]) => printTags(tags, skills, language)
    : null;
  const onPaper = printCv({
    ...{ text, lists, tagsOf, language, skills: printed, words: words[language] },
    hasPrivacyLine: settings.privacyConsent === true,
  });
  const exportPdf = ({ currentTarget }: MouseEvent<HTMLButtonElement>) => {
    exportButton.current = currentTarget;
    setIsExporting(true);
  };
  const duplicate = (className: string, isCompact = false) =>
    cv.content && (
      <DuplicateCv
        cv={{ ...settings, id: cv.id, role: cv.role }}
        roles={roles}
        maxName={limits.name}
        saveFirst={flush}
        {...{ className, isCompact }}
      />
    );
  const { label, length, max } = focused ?? { label: "", length: 0, max: Infinity };
  const counter = length >= max * 0.8 && t("counter", { count: length, max });

  return (
    <div
      onFocus={({ target }) => {
        setFocusedId(target.id);
      }}
      onBlur={({ currentTarget, relatedTarget }) => {
        setFocusedId("");
        if (!currentTarget.contains(relatedTarget)) saveNow();
      }}
      className="lg:-mr-[calc(24px+env(safe-area-inset-right))] lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_400px]"
    >
      <div className="min-w-0">
        {props.children}
        {cv.needsTranslation && cv.clonedFrom && cv.content && !isTranslating && (
          <TranslateNotice
            source={cv.clonedFrom.name}
            language={language}
            onDismiss={() => {
              setIsTranslating(true);
              edit({ needsTranslation: false });
              document.getElementById("content")?.focus();
            }}
          />
        )}
        {/* What the status says has a line of its own. So the bar and the page under it stay where
            they are, and a button is still under the pointer once the field before it lost the focus. */}
        <div className="top-0 z-10 @container flex max-w-[780px] flex-wrap items-center gap-x-2 bg-ground py-0.5 md:sticky">
          <SaveStatus status={status} />
          {checks.length > 0 && (
            <button
              type="button"
              onClick={showNextCheck}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-control px-1.5 text-meta font-semibold hover:bg-hover handheld:hidden"
            >
              <CircleAlert aria-hidden size={16} className="text-mute" />
              {t("check.count", { count: checks.length })}
            </button>
          )}
          <div className="order-last min-w-0 basis-full text-meta md:min-h-5">
            {/* What is missing names the field already. */}
            {focused && !check && (
              <p className="handheld:hidden">
                {label}
                {counter && length < max && <span className="text-mute"> · {counter}</span>}
              </p>
            )}
            {/* The keys stop working at the limit, without a sound. */}
            <p role="status" className="font-bold empty:hidden handheld:hidden">
              {length >= max && counter}
            </p>
            <p role="status" className="font-semibold empty:hidden handheld:hidden">
              {check && describe(check)}
            </p>
            <p id={emailErrorId} role="status" className="font-semibold empty:hidden">
              {isEmailWrong && t("emailWrong")}
            </p>
            <p role="status" className="font-semibold empty:hidden">
              {!isTyping && hasWaiting(lists) && t("entry.waiting")}
            </p>
          </div>
          <div className="ml-auto flex gap-2">
            <CvDetailsSheet isOpen={isSheetOpen} onOpenChange={setIsSheetOpen}>
              {details}
            </CvDetailsSheet>
            {duplicate("handheld:hidden", true)}
            {cv.content && (
              <Button size="small" className="handheld:hidden" onClick={exportPdf}>
                <FileDown aria-hidden size={16} />
                {t("export.title")}
              </Button>
            )}
          </div>
        </div>
        {cv.content ? (
          <>
            <div className="hidden handheld:block">
              <p className="text-meta text-mute">{t("phoneNote")}</p>
              <Button variant="ink" className="mt-2 min-h-10 w-full" onClick={exportPdf}>
                <FileDown aria-hidden size={16} />
                {t("export.title")}
              </Button>
              {duplicate("mt-2 w-full")}
              <a
                href={`#${CV_DETAILS}`}
                className="my-1 inline-flex min-h-10 items-center gap-1.5 font-semibold underline underline-offset-2"
              >
                <ArrowDown aria-hidden size={16} />
                {t("toDetails")}
              </a>
              <ReadingPage cv={onPaper} language={language} words={words[language]} />
            </div>
            <ProofSheet
              id={cv.id}
              name={settings.name}
              cv={onPaper}
              template={template}
              language={language}
              words={words[language]}
              checks={checks.map(describe)}
              isOpen={isExporting}
              onClose={() => {
                setIsExporting(false);
              }}
              onClosed={(isFixing) => {
                if (isFixing) showCheck(checks[0]);
                else exportButton.current?.focus();
              }}
            />
            <div className="handheld:hidden">
              <FieldReport value={onFocus}>
                <PaperPage
                  template={template}
                  text={text}
                  printed={printed}
                  language={language}
                  words={words[language]}
                  limits={limits}
                  onChange={write}
                  onEmailLeft={() => {
                    setIsEmailWrong(!isAddress(text.email));
                  }}
                  emailErrorId={isEmailWrong ? emailErrorId : undefined}
                  hasPrivacyLine={settings.privacyConsent === true}
                  links={
                    <Links
                      links={lists.links}
                      change={(update) => {
                        const links = update(latest.current.links);
                        change({ links }, { links: toSavedLinks(links) });
                      }}
                      isOpen={selected === "links"}
                      onOpen={() => {
                        setSelected("links");
                      }}
                      limits={limits.link}
                      onTyping={setIsTyping}
                    />
                  }
                  list={(section) => (
                    <Entries
                      template={template}
                      tagsOf={tagsOf}
                      section={section}
                      entries={lists[section]}
                      change={(update) => {
                        // Undo may bring back a job with a skill that was removed since.
                        const entries = keepTags(
                          update(latest.current[section]),
                          idsOf(latestSkills.current),
                        );
                        change({ [section]: entries }, { [section]: toSaved(section, entries) });
                      }}
                      selected={selected}
                      onSelect={setSelected}
                      language={language}
                      words={words[language]}
                      limits={limits.entry}
                      tags={{
                        ...{ options, skills, onCv, asked, language },
                        isCvFull: skills.length >= limits.skills,
                        onNewSkill: addSkill,
                      }}
                      onTyping={setIsTyping}
                    />
                  )}
                />
              </FieldReport>
            </div>
          </>
        ) : (
          props.repair
        )}
      </div>
      <CvDetails>{details}</CvDetails>
      {/* Lets the picker move to the top of a phone's screen, above the keyboard. */}
      <div aria-hidden className="phone:h-[60dvh] lg:hidden" />
    </div>
  );
}
