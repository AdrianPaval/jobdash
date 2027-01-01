type Text = string | null;

/** What is checked of a CV: of its content as it is stored, or as it stands on the page. */
export type CheckedCv = {
  basics: { fullName: Text; email: Text; phone: Text };
  experience: { id: string; role: Text; organisation: Text; start: Text }[];
  projects: { id: string; name: Text; start: Text }[];
  education: { id: string; qualification: Text; institution: Text; start: Text }[];
  certifications: { id: string; name: Text }[];
};

const isMissing = (text: unknown) => typeof text !== "string" || text.trim() === "";

/**
 * The essentials that are missing, by their place, in the order of the page. Warnings: they never stop
 * anything. Without Zod, because the editor counts them while the CV is written.
 */
export function cvCompleteness(content: CheckedCv): string[] {
  const { basics, experience, projects, education, certifications } = content;
  const missing = <Entry extends { id: string }>(
    section: string,
    entries: Entry[],
    fields: (keyof Entry & string)[],
  ) =>
    entries.flatMap((entry) =>
      fields
        .filter((field) => isMissing(entry[field]))
        .map((field) => `${section}.${entry.id}.${field}`),
    );
  return [
    ...(isMissing(basics.fullName) ? ["basics.fullName"] : []),
    ...(isMissing(basics.email) && isMissing(basics.phone) ? ["basics.contact"] : []),
    ...missing("experience", experience, ["role", "organisation", "start"]),
    ...missing("projects", projects, ["name", "start"]),
    ...missing("education", education, ["qualification", "institution", "start"]),
    ...missing("certifications", certifications, ["name"]),
  ];
}
