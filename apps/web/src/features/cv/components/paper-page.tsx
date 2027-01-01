import type { Cv, CvLimits } from "@jobdash/core";
import { useTranslations } from "next-intl";
import { Fragment, type ComponentProps, type ReactNode } from "react";
import type { Section } from "../entries";
import { textFieldId } from "../checks";
import type { printSkills, SkillWords } from "../print-skills";
import { PaperField } from "./paper-field";

export type TextField = keyof CvLimits["text"];
export type PageText = Record<TextField, string>;
/** What the template prints around the user's text, in the CV's language. */
export type PrintWords = Record<
  Section | "summary" | "present" | "skills" | "languages" | "privacy",
  string
> &
  SkillWords;
export type Template = Cv["template"];

type Props = {
  template: Template;
  text: PageText;
  printed: ReturnType<typeof printSkills>;
  language: "en" | "it";
  words: PrintWords;
  limits: CvLimits;
  onChange: (field: TextField, value: string) => void;
  onEmailLeft: () => void;
  /** Said about the email address when it isn't one. */
  emailErrorId: string | undefined;
  /** At the end of the contacts. */
  links: ReactNode;
  hasPrivacyLine: boolean;
  /** One of the lists, such as the jobs. */
  list: (section: Section) => ReactNode;
};

export const HEADINGS: Record<Template, string> = {
  letter:
    "mx-1 mb-1.5 border-b border-line pb-1 font-letter text-[17px] leading-[1.2] font-bold text-ink",
  compact:
    "mx-1 mb-1 w-fit border-b-[1.5px] border-ink text-[11.5px] leading-[1.38] font-bold tracking-[0.06em] text-ink uppercase",
};
const PAGE: Record<Template, string> = {
  letter: "text-[14px] leading-[1.45]",
  compact: "text-[13px] leading-[1.38]",
};
const WRAP = "mx-1 [overflow-wrap:anywhere]";

/** The CV in its template, to write on. White in the dark theme too: it is the document. */
export function PaperPage(props: Props) {
  const { template, text, printed, language, words, limits, list } = props;
  const { onChange, onEmailLeft, emailErrorId } = props;
  const t = useTranslations("cvs");
  const isCompact = template === "compact";
  const field = (
    name: TextField,
    look: Partial<ComponentProps<typeof PaperField>> & { className?: string } = {},
  ) => (
    <PaperField
      id={textFieldId(name)}
      label={t(`text.${name}`)}
      value={text[name]}
      max={limits.text[name]}
      onChange={(value) => {
        onChange(name, value);
      }}
      {...look}
    />
  );
  // A field's text goes by its own alignment, not by that of the page around it.
  const contact = isCompact ? { className: "*:text-right" } : {};
  const contacts = [
    [
      "email",
      field("email", {
        ...{ ...EMAIL_FIELD, ...contact, onBlur: onEmailLeft },
        ...describeError(emailErrorId),
      }),
    ],
    ["phone", field("phone", { ...contact, autoComplete: "tel", inputMode: "tel" })],
    ["city", field("city", { ...contact, autoComplete: "address-level2" })],
  ] as const;
  const fullName = (className: string) =>
    field("fullName", { autoComplete: "name", className: `!block font-bold ${className}` });
  const headline = (className: string) =>
    field("headline", {
      autoComplete: "organization-title",
      className: `mt-0.5 !block ${className}`,
    });
  const part = (title: string, children: ReactNode) => (
    <section className={isCompact ? "mb-3" : "mb-5"}>
      <h2 className={HEADINGS[template]}>{title}</h2>
      {children}
    </section>
  );

  const summary = part(words.summary, field("summary", { isLong: true, className: "!block" }));
  const skills =
    printed.skills &&
    part(
      words.skills,
      isCompact ? (
        printed.groups.map((group) => (
          <p key={group.title} className={WRAP}>
            <b>{group.title}:</b> {group.skills}
          </p>
        ))
      ) : (
        <p className={WRAP}>{printed.skills}</p>
      ),
    );
  const languages =
    printed.languages && part(words.languages, <p className={WRAP}>{printed.languages}</p>);

  return (
    <div
      role="group"
      aria-label={t("page")}
      lang={language}
      data-template={template}
      className={`paper @container aspect-[210/297] max-w-[780px] rounded-hair border border-line px-7 py-9 xl:px-9 2xl:px-13 2xl:py-13 ${PAGE[template]}`}
    >
      {isCompact ? (
        <>
          <div className="flex items-start gap-5">
            <div className="min-w-0 flex-1">
              {fullName("text-[26px] leading-[1.15]")}
              {headline("text-[14.5px]")}
            </div>
            <div className="flex min-w-0 flex-1 flex-col items-end text-right text-[12px]">
              {contacts.map(([name, one]) => (
                <Fragment key={name}>{one}</Fragment>
              ))}
              <div className="flex w-full flex-wrap justify-end">{props.links}</div>
            </div>
          </div>
          <div className="mx-1 mt-2 mb-3.5 border-b-2 border-ink" />
          {skills}
          {languages}
          {summary}
          {list("experience")}
          {list("projects")}
          <div className="grid gap-x-6 @xl:grid-cols-2">
            {list("education")}
            {list("certifications")}
          </div>
        </>
      ) : (
        <>
          <div className="mb-5">
            {fullName("font-letter text-[32px] leading-[1.15]")}
            {headline("text-[16px]")}
            <div className="mt-1 flex flex-wrap items-start">
              {contacts.map(([name, one], index) => (
                <Fragment key={name}>
                  {index > 0 && (
                    <span aria-hidden className="py-0.5">
                      ·
                    </span>
                  )}
                  {one}
                </Fragment>
              ))}
              {props.links}
            </div>
            <div className="mx-1 mt-3 border-b border-ink" />
          </div>
          {summary}
          {list("experience")}
          {list("projects")}
          {list("education")}
          {list("certifications")}
          {skills}
          {languages}
        </>
      )}
      {props.hasPrivacyLine && <p className="mx-1 mt-6 text-[11px] text-mute">{words.privacy}</p>}
    </div>
  );
}

const EMAIL_FIELD = { autoComplete: "email", inputMode: "email" } as const;
const describeError = (id: string | undefined) =>
  id === undefined ? {} : { "aria-invalid": true, "aria-describedby": id };
