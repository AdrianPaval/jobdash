import { normalizedPostingSchema, type NormalizedPosting } from "@jobdash/core";

/** What an adapter makes of one item: a posting, or why there is none. */
export type Mapped = NormalizedPosting | "invalid" | "skipped";

/** Maps a page's items. One bad item is counted and never costs the others. */
export function readItems(items: unknown[], mapItem: (item: unknown) => Mapped) {
  const postings: NormalizedPosting[] = [];
  const count = { invalid: 0, skipped: 0 };
  for (const item of items) {
    const mapped = mapItem(item);
    if (typeof mapped === "string") {
      count[mapped]++;
      continue;
    }
    const checked = normalizedPostingSchema.safeParse(mapped);
    if (checked.success) postings.push(checked.data);
    else count.invalid++;
  }
  return { postings, ...count };
}
