import type { CvLimits, CvSkill } from "@jobdash/core";
import { useTranslations } from "next-intl";
import { Fragment, type ComponentProps, type ReactNode } from "react";
import type { Section } from "../entries";
import { PaperField } from "./paper-field";

export type TextField = keyof CvLimits["text"];
export type PageText = Record<TextField, string>;
/** What the template prints around the user's text, in the CV's language. */
export type LetterWords = Record<
  Section | "summary" | "present" | "skills" | "languages" | "native" | "privacy",
  string
>;

type Props = {
  text: PageText;
  skills: CvSkill[];
  language: "en" | "it";
  words: LetterWords;
  limits: CvLimits;
  onChange: (field: TextField, value: string) => void;
  onEmailLeft: () => void;
  /** Said about the email address when it isn't one. */
  emailErrorId: string | undefined;
  /** At the end of the contact line. */
  links: ReactNode;
  hasPrivacyLine: boolean;
  /** The lists, such as the jobs. */
  children: ReactNode;
};

export const HEADING =
  "mx-1 mb-1.5 border-b border-line pb-1 font-letter text-[17px] leading-[1.2] font-bold text-ink";

/** The CV in the Letter template, to write on. White in the dark theme too: it is the document. */
export function LetterPage(props: Props) {
  const { text, skills, language, words, limits, onChange, onEmailLeft, emailErrorId } = props;
  const t = useTranslations("cvs");
  const field = (
    name: TextField,
    look: Partial<ComponentProps<typeof PaperField>> & { className?: string } = {},
  ) => (
    <PaperField
      label={t(`text.${name}`)}
      value={text[name]}
      max={limits.text[name]}
      onChange={(value) => {
        onChange(name, value);
      }}
      {...look}
    />
  );
  const contacts = [
    [
      "email",
      field("email", { ...EMAIL_FIELD, onBlur: onEmailLeft, ...describeError(emailErrorId) }),
    ],
    ["phone", field("phone", { autoComplete: "tel", inputMode: "tel" })],
    ["city", field("city", { autoComplete: "address-level2" })],
  ] as const;
  const label = (skill: CvSkill) => skill.label[language];
  const byLabel = skills.toSorted((a, b) => label(a).localeCompare(label(b), language));
  // Without the demand of a role's market (issue #20): by years, then by name.
  const printed = byLabel
    .filter(({ isLanguage }) => !isLanguage)
    .sort((a, b) => (b.years ?? -1) - (a.years ?? -1));
  const spoken = byLabel.filter(({ isLanguage }) => isLanguage);

  return (
    <div
      role="group"
      aria-label={t("page")}
      lang={language}
      className="paper aspect-[210/297] max-w-[780px] rounded-hair border border-line px-7 py-9 text-[14px] leading-[1.45] xl:px-9 2xl:px-13 2xl:py-13"
    >
      <div className="mb-5">
        {field("fullName", {
          autoComplete: "name",
          className: "!block font-letter text-[32px] leading-[1.15] font-bold",
        })}
        {field("headline", {
          autoComplete: "organization-title",
          className: "mt-0.5 !block text-[16px]",
        })}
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
      <section className="mb-5">
        <h2 className={HEADING}>{words.summary}</h2>
        {field("summary", { isLong: true, className: "!block" })}
      </section>
      {props.children}
      {printed.length > 0 && (
        <section className="mb-5">
          <h2 className={HEADING}>{words.skills}</h2>
          <p className="mx-1 [overflow-wrap:anywhere]">{printed.map(label).join(" · ")}</p>
        </section>
      )}
      {spoken.length > 0 && (
        <section>
          <h2 className={HEADING}>{words.languages}</h2>
          <p className="mx-1 [overflow-wrap:anywhere]">
            {spoken
              .map((one) => {
                const level = one.level === "native" ? words.native : one.level;
                return level ? `${label(one)} (${level})` : label(one);
              })
              .join(" · ")}
          </p>
        </section>
      )}
      {props.hasPrivacyLine && <p className="mx-1 mt-6 text-[11px] text-mute">{words.privacy}</p>}
    </div>
  );
}

const EMAIL_FIELD = { autoComplete: "email", inputMode: "email" } as const;
const describeError = (id: string | undefined) =>
  id === undefined ? {} : { "aria-invalid": true, "aria-describedby": id };
