import { Fragment, type ReactNode } from "react";
import { shortUrl } from "../entries";
import { HEADINGS, PAGE } from "../looks";
import type { PrintedCv, PrintedEntry } from "../print-cv";
import type { PrintWords, Template } from "./paper-page";

type PageProps = {
  cv: PrintedCv;
  template: Template;
  words: PrintWords;
  /** To read, with headings and links. Without it, it is a picture. */
  isToRead?: boolean;
};

/** The page as it prints, to look at. The editor's page and the PDF have the same sizes and order. */
export function StaticPage({ cv, template, words, isToRead = false }: PageProps) {
  const Heading = isToRead ? "h2" : "p";
  const isCompact = template === "compact";
  const part = (title: string, children: ReactNode) => (
    <div className={isCompact ? "mb-3" : "mb-5"}>
      <Heading className={HEADINGS[template]}>{title}</Heading>
      <div className={BLOCK}>{children}</div>
    </div>
  );
  const list = (name: PrintedCv["sections"][number]["section"]) => {
    const found = cv.sections.find(({ section }) => section === name);
    return (
      found &&
      part(
        found.title,
        found.entries.map((one) => <Entry key={one.id} {...{ one, words, isToRead }} />),
      )
    );
  };
  const summary = cv.summary && part(words.summary, cv.summary);
  const languages = cv.languages && part(words.languages, cv.languages);
  const contacts = [
    ...cv.contacts,
    ...cv.links.map(({ id, url, name }) => (
      <WebText key={id} {...{ url, isToRead }}>
        {name}
      </WebText>
    )),
  ];
  return (
    <div
      className={`paper px-14 py-13 ${isToRead ? "min-h-[1103px]" : "h-full"} ${PAGE[template]}`}
    >
      {isCompact ? (
        <>
          <div className="mx-1 mb-3.5 flex gap-5 border-b-2 border-ink pb-2">
            <div className="flex-1 [overflow-wrap:anywhere]">
              <p className="text-[26px] leading-[1.15] font-bold">{cv.fullName}</p>
              <p className="text-[14.5px]">{cv.headline}</p>
            </div>
            <div className="flex-1 text-right text-[12px] [overflow-wrap:anywhere]">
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
          <div className="mx-1 mb-5 border-b border-ink pb-3 [overflow-wrap:anywhere]">
            <p className="font-letter text-[32px] leading-[1.15] font-bold">{cv.fullName}</p>
            <p className="text-[16px]">{cv.headline}</p>
            <p className="mt-1">
              {contacts.map((contact, index) => (
                <Fragment key={index}>
                  {index > 0 && " · "}
                  {contact}
                </Fragment>
              ))}
            </p>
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

type EntryProps = { one: PrintedEntry; words: PrintWords; isToRead: boolean };

function Entry({ one, words, isToRead }: EntryProps) {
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
      {location && <p className="text-[13px] text-mute">{location}</p>}
      {url && (
        <p className="text-[13px] text-mute">
          <WebText {...{ url, isToRead }}>{shortUrl(url)}</WebText>
        </p>
      )}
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

/** A web address: a link on a page to read, and only its words on a picture. */
function WebText({
  url,
  isToRead,
  children,
}: {
  url: string;
  isToRead: boolean;
  children: ReactNode;
}) {
  if (!isToRead) return children;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-block min-h-6 underline underline-offset-2"
    >
      {children}
    </a>
  );
}
