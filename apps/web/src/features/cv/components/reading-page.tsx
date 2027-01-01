import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { shortUrl } from "../entries";
import type { PrintedCv } from "../print-cv";
import type { PrintWords } from "./paper-page";

type Props = { cv: PrintedCv; language: "en" | "it"; words: PrintWords };

const WRAP = "[overflow-wrap:anywhere] whitespace-pre-wrap";

/**
 * What the CV says, to read on a phone. In the Letter template's words and order, but as wide as the
 * screen and in the size of any other text, not as the sheet that prints.
 */
export function ReadingPage({ cv, language, words }: Props) {
  const t = useTranslations("cvs");
  const { fullName, headline, contacts, links, summary, sections, skills, languages } = cv;
  const isEmpty =
    !(fullName || headline || summary || skills || languages) &&
    contacts.length + links.length + sections.length === 0;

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
      {fullName && (
        <p className={`font-letter text-[26px] leading-tight font-bold ${WRAP}`}>{fullName}</p>
      )}
      {headline && <p className={`mt-0.5 ${WRAP}`}>{headline}</p>}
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
      {summary && (
        <Part title={words.summary}>
          <p className={WRAP}>{summary}</p>
        </Part>
      )}
      {sections.map(({ section, title, entries }) => (
        <Part key={section} title={title}>
          {entries.map(({ id, title, subtitle, dates, location, url, text, highlights, tech }) => (
            <div key={id} className="mt-3 first:mt-0">
              <p className={WRAP}>
                <b>{title}</b>
                {title && subtitle && " · "}
                {subtitle}
              </p>
              <p className={`text-[14px] text-mute empty:hidden ${WRAP}`}>
                {[dates, location].filter(Boolean).join(" · ")}
              </p>
              {url && (
                <p>
                  <WebLink url={url}>{shortUrl(url)}</WebLink>
                </p>
              )}
              {text && <p className={`mt-1 ${WRAP}`}>{text}</p>}
              {highlights.length > 0 && (
                <ul className="mt-1 list-disc pl-5">
                  {highlights.map((text, index) => (
                    <li key={index} className={WRAP}>
                      {text}
                    </li>
                  ))}
                </ul>
              )}
              {tech && (
                <p className={`mt-1 text-[14px] text-mute ${WRAP}`}>
                  {words.tech}: {tech}
                </p>
              )}
            </div>
          ))}
        </Part>
      ))}
      {skills && (
        <Part title={words.skills}>
          <p className={WRAP}>{skills}</p>
        </Part>
      )}
      {languages && (
        <Part title={words.languages}>
          <p className={WRAP}>{languages}</p>
        </Part>
      )}
      {cv.privacy && <p className="mt-6 text-[14px] text-mute">{cv.privacy}</p>}
    </div>
  );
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
