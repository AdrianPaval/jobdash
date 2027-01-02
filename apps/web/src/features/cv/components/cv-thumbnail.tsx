import type { Cv, MarketFit } from "@jobdash/core";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment, type ReactNode } from "react";
import { shortUrl } from "../entries";
import { HEADINGS, PAGE } from "../looks";
import type { PrintedCv, PrintedEntry } from "../print-cv";
import { printSaved } from "../read-cv";
import type { PrintWords, Template } from "./paper-page";

type Props = { cv: Cv; market: MarketFit | undefined; words: PrintWords };

/**
 * A CV's first page, as small as a stamp. A picture to know the CV by, so it is hidden from screen
 * readers, and it is made of HTML: the list must not load the PDF code.
 */
export function CvThumbnail({ cv, market, words }: Props) {
  const t = useTranslations("cvs.repair");
  return (
    <div
      aria-hidden
      className="h-[136px] w-24 overflow-hidden rounded-hair border border-line select-none phone:h-[91px] phone:w-16"
    >
      {cv.content ? (
        <div
          lang={cv.language}
          className="pointer-events-none h-[1103px] [text-rendering:geometricPrecision] w-[780px] overflow-hidden [zoom:0.1206] phone:[zoom:0.0795]"
        >
          <StaticPage cv={printSaved(cv, market, words)} template={cv.template} words={words} />
        </div>
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-1 bg-ground p-1 text-center text-tag font-bold text-mute">
          <CircleAlert size={16} />
          {t("tag")}
        </div>
      )}
    </div>
  );
}

type PageProps = { cv: PrintedCv; template: Template; words: PrintWords };

/** The page as it prints, to look at. The editor's page and the PDF have the same sizes and order. */
function StaticPage({ cv, template, words }: PageProps) {
  const isCompact = template === "compact";
  const part = (title: string, children: ReactNode) => (
    <div className={isCompact ? "mb-3" : "mb-5"}>
      <p className={HEADINGS[template]}>{title}</p>
      <div className={BLOCK}>{children}</div>
    </div>
  );
  const list = (name: PrintedCv["sections"][number]["section"]) => {
    const found = cv.sections.find(({ section }) => section === name);
    return (
      found &&
      part(
        found.title,
        found.entries.map((one) => <Entry key={one.id} {...{ one, words }} />),
      )
    );
  };
  const summary = cv.summary && part(words.summary, cv.summary);
  const languages = cv.languages && part(words.languages, cv.languages);
  const contacts = [...cv.contacts, ...cv.links.map(({ name }) => name)];
  return (
    <div className={`paper h-full px-14 py-13 ${PAGE[template]}`}>
      {isCompact ? (
        <>
          <div className="mx-1 mb-3.5 flex gap-5 border-b-2 border-ink pb-2">
            <div className="flex-1">
              <p className="text-[26px] leading-[1.15] font-bold">{cv.fullName}</p>
              <p className="text-[14.5px]">{cv.headline}</p>
            </div>
            <div className="flex-1 text-right text-[12px]">
              {contacts.map((contact, index) => (
                <p key={index}>{contact}</p>
              ))}
            </div>
          </div>
          {cv.groups.length > 0 &&
            part(
              words.skills,
              cv.groups.map(({ title, skills }) => (
                <p key={title}>
                  <b>{title}:</b> {skills}
                </p>
              )),
            )}
          {languages}
          {summary}
          {list("experience")}
          {list("projects")}
          <div className="grid grid-cols-2 gap-x-6">
            {list("education")}
            {list("certifications")}
          </div>
        </>
      ) : (
        <>
          <div className="mx-1 mb-5 border-b border-ink pb-3">
            <p className="font-letter text-[32px] leading-[1.15] font-bold">{cv.fullName}</p>
            <p className="text-[16px]">{cv.headline}</p>
            <p className="mt-1">{contacts.join(" · ")}</p>
          </div>
          {summary}
          {list("experience")}
          {list("projects")}
          {list("education")}
          {list("certifications")}
          {cv.skills && part(words.skills, cv.skills)}
          {languages}
        </>
      )}
      {cv.privacy && <p className="mx-1 mt-6 text-[11px] text-mute">{cv.privacy}</p>}
    </div>
  );
}

const BLOCK = "mx-1 [overflow-wrap:anywhere] whitespace-pre-wrap";

function Entry({ one, words }: { one: PrintedEntry; words: PrintWords }) {
  const { title, subtitle, dates, location, url, text, highlights, tech } = one;
  return (
    <div className="mt-2.5 first:mt-0">
      <p className="flex justify-between gap-3">
        <span>
          <b>{title}</b>
          {title && subtitle && " · "}
          {subtitle}
        </span>
        <span className="flex-none">{dates}</span>
      </p>
      {[location, url && shortUrl(url)].map((line, index) => (
        <Fragment key={index}>{line && <p className="text-[13px] text-mute">{line}</p>}</Fragment>
      ))}
      {text && <p>{text}</p>}
      {highlights.map((highlight, index) => (
        <p key={index} className="flex gap-2 pl-1">
          <span>•</span>
          <span>{highlight}</span>
        </p>
      ))}
      {tech && (
        <p className="text-[13px] text-mute">
          {words.tech}: {tech}
        </p>
      )}
    </div>
  );
}
