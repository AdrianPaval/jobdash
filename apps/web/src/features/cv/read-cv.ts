import type { Cv, MarketFit } from "@jobdash/core";
import { FIT_SKILLS } from "@jobdash/core/fit";
import type { PageText, PrintWords } from "./components/paper-page";
import { readEntries, readLinks, type Entries, type Link } from "./entries";
import { printCv } from "./print-cv";
import { printSkills, printTags } from "./print-skills";

export type Lists = Entries & { links: Link[] };

export const textOf = ({ content }: Cv): PageText => ({
  fullName: content?.basics.fullName ?? "",
  headline: content?.basics.headline ?? "",
  email: content?.basics.email ?? "",
  phone: content?.basics.phone ?? "",
  city: content?.basics.location.city ?? "",
  summary: content?.summary ?? "",
});

export const listsOf = ({ content }: Cv): Lists => ({
  links: readLinks(content?.basics.links ?? []),
  experience: readEntries("experience", content?.experience ?? []),
  projects: readEntries("projects", content?.projects ?? []),
  education: readEntries("education", content?.education ?? []),
  certifications: readEntries("certifications", content?.certifications ?? []),
});

/** What the market asks for: the share of jobs, and the place in the order of demand. */
export type Asked = ReadonlyMap<number, { share: number; rank: number; isCounted: boolean }>;

export const askedIn = (market: MarketFit | undefined): Asked | null =>
  market?.status === "ok"
    ? new Map(
        market.skills.map(({ id, share }, index) => [
          id,
          { share, rank: index + 1, isCounted: index < FIT_SKILLS },
        ]),
      )
    : null;

/** What a CV prints as it is saved. */
export function printSaved(cv: Cv, market: MarketFit | undefined, words: PrintWords) {
  const { language, skills, templateOptions } = cv;
  return printCv({
    ...{ text: textOf(cv), lists: listsOf(cv), language, words },
    skills: printSkills(skills, {
      ...{ language, words, asked: askedIn(market) },
      hasYears: templateOptions.skillYears,
    }),
    tagsOf: templateOptions.techLine ? (tags) => printTags(tags, skills, language) : null,
    hasPrivacyLine: cv.content?.privacyConsent === true,
  });
}
