import { cvCompleteness } from "@jobdash/core/completeness";
import { toSaved, type Entries, type Section } from "./entries";

type Part = "title" | "subtitle" | "start";
/** Something essential that the page still lacks, and the field where it goes. */
export type Check = { fieldId: string } & (
  | { section: "basics"; part: "fullName" | "contact" }
  | { section: Section; part: Part; entry: string }
);

/** The editor moves the focus to a field by its ID. There is one editor on a page. */
export const textFieldId = (name: string) => `cv-text-${name}`;
export const entryFieldId = (section: Section, entry: string, part: string) =>
  `cv-${section}-${entry}-${part}`;

/** What an entry's fields are called on the page. */
const PARTS: Record<string, Part> = {
  role: "title",
  name: "title",
  qualification: "title",
  organisation: "subtitle",
  institution: "subtitle",
  start: "start",
};

type Basics = { fullName: string; email: string; phone: string };

/** What is still missing, in the order of the page. */
export function findChecks(basics: Basics, entries: Entries): Check[] {
  const missing = cvCompleteness({
    basics,
    experience: toSaved("experience", entries.experience),
    projects: toSaved("projects", entries.projects),
    education: toSaved("education", entries.education),
    certifications: toSaved("certifications", entries.certifications),
  });
  return missing.flatMap((place): Check[] => {
    if (place === "basics.fullName")
      return [{ section: "basics", part: "fullName", fieldId: textFieldId("fullName") }];
    if (place === "basics.contact")
      return [{ section: "basics", part: "contact", fieldId: textFieldId("email") }];
    const [section, entry = "", field = ""] = place.split(".") as [Section, string, string];
    const part = PARTS[field];
    return part ? [{ section, entry, part, fieldId: entryFieldId(section, entry, part) }] : [];
  });
}
