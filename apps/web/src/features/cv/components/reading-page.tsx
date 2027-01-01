import type { CvSkill } from "@jobdash/core";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { printDates, SECTIONS, shortUrl, type Entries, type Entry, type Link } from "../entries";
import { printSkills } from "../print-skills";
import type { LetterWords, PageText } from "./letter-page";

type Props = {
  text: PageText;
  lists: Entries & { links: Link[] };
  skills: CvSkill[];
  language: "en" | "it";
  words: LetterWords;
  hasPrivacyLine: boolean;
};

const WRAP = "[overflow-wrap:anywhere] whitespace-pre-wrap";

/**
 * What the CV says, to read on a phone. In the Letter template's words and order, but as wide as the
 * screen and in the size of any other text, not as the sheet that prints.
 */
export function ReadingPage({ text, lists, skills, language, words, hasPrivacyLine }: Props) {
  const t = useTranslations("cvs");
  const { fullName, headline, summary } = text;
  const contacts = [text.email, text.phone, text.city].map((one) => one.trim()).filter(Boolean);
  const links = lists.links.flatMap(({ id, label, url }) =>
    url === null ? [] : [{ id, url, name: label.trim() || shortUrl(url) }],
  );
  const printed = printSkills(skills, language, words.native);
  const sections = SECTIONS.map((section) => ({
    section,
    entries: lists[section].map((entry) => read(entry)).filter(({ isEmpty }) => !isEmpty),
  })).filter(({ entries }) => entries.length > 0);
  const isEmpty =
    ![fullName, headline, summary].some((one) => one.trim()) &&
    contacts.length + links.length + sections.length + skills.length === 0;

  return (
    <div
      role="group"
      aria-label={t("reading")}
      lang={language}
      className="paper rounded-sheet border border-line px-4 py-5 text-[16px] leading-normal"
    >
      {isEmpty && (
        <p lang={undefined} className="text-mute">
          {t("readingEmpty")}
        </p>
      )}
      {fullName.trim() && (
        <p className={`font-letter text-[26px] leading-tight font-bold ${WRAP}`}>{fullName}</p>
      )}
      {headline.trim() && <p className={`mt-0.5 ${WRAP}`}>{headline}</p>}
      {contacts.length > 0 && <p className={`mt-1 ${WRAP}`}>{contacts.join(" · ")}</p>}
      {links.length > 0 && (
        <ul>
          {links.map(({ id, url, name }) => (
            <li key={id}>
              <WebLink url={url}>{name}</WebLink>
            </li>
          ))}
        </ul>
      )}
      {summary.trim() && (
        <Part title={words.summary}>
          <p className={WRAP}>{summary}</p>
        </Part>
      )}
      {sections.map(({ section, entries }) => (
        <Part key={section} title={words[section]}>
          {entries.map(({ id, title, subtitle, dates, location, url, text, highlights }) => {
            const line = [printDates(section, dates, language, words.present), location];
            return (
              <div key={id} className="mt-3 first:mt-0">
                <p className={WRAP}>
                  <b>{title}</b>
                  {title && subtitle && " · "}
                  {subtitle}
                </p>
                <p className={`text-[14px] text-mute empty:hidden ${WRAP}`}>
                  {line.filter(Boolean).join(" · ")}
                </p>
                {url && (
                  <p>
                    <WebLink url={url}>{shortUrl(url)}</WebLink>
                  </p>
                )}
                {text && <p className={`mt-1 ${WRAP}`}>{text}</p>}
                {highlights.length > 0 && (
                  <ul className="mt-1 list-disc pl-5">
                    {highlights.map(({ key, text }) => (
                      <li key={key} className={WRAP}>
                        {text}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </Part>
      ))}
      {printed.skills.length > 0 && (
        <Part title={words.skills}>
          <p className={WRAP}>{printed.skills.join(" · ")}</p>
        </Part>
      )}
      {printed.languages.length > 0 && (
        <Part title={words.languages}>
          <p className={WRAP}>{printed.languages.join(" · ")}</p>
        </Part>
      )}
      {hasPrivacyLine && <p className="mt-6 text-[14px] text-mute">{words.privacy}</p>}
    </div>
  );
}

/** An entry as it prints: without spaces around its texts, and without the lines still to write. */
function read(entry: Entry) {
  const [title, subtitle, location, text] = [
    entry.title,
    entry.subtitle,
    entry.location,
    entry.text,
  ].map((one) => one.trim());
  const highlights = entry.highlights.filter((one) => one.text.trim() !== "");
  const { id, dates, url } = entry;
  const isEmpty =
    !(title || subtitle || location || text || url || dates.start || dates.end) &&
    highlights.length === 0;
  return { id, title, subtitle, location, text, highlights, dates, url, isEmpty };
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 border-b border-line pb-1 font-letter text-[19px] leading-tight font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

const WebLink = ({ url, children }: { url: string; children: ReactNode }) => (
  <a
    href={url}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-block min-h-6 underline underline-offset-2 [overflow-wrap:anywhere]"
  >
    {children}
  </a>
);
