import { posting, postingDescription } from "@jobdash/db/schema/jobs";
import { and, asc, eq, gt, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { Deps } from "../create-core";
import { inList } from "../in-list";
import { salaryColumns } from "./salary/index";
import { SALARY_CONFIG_VERSION } from "./salary/annual";
import { SALARY_PARSER_VERSION } from "./salary/parse";
import { refreshJobs } from "./refresh-jobs";

/** A step reads this many texts at most, a few hundred kilobytes. */
const POSTINGS_PER_STEP = 100;

/**
 * Reads the salaries of the next stored postings that an older parser, or older rates, were used for: the
 * open ones, and the closed ones that still have their text. Call it again with `next` until that is null.
 * One that has been read isn't found again, so a repeated step is safe.
 */
export async function readSalaries({ db, clock }: Deps, { after }: { after: number | null }) {
  const rows = await db
    .select({ posting, text: postingDescription.textPlain })
    .from(posting)
    .leftJoin(postingDescription, eq(postingDescription.postingId, posting.id))
    .where(
      and(
        gt(posting.id, after ?? 0),
        or(
          sql`${posting.salaryParserVersion} is not ${SALARY_PARSER_VERSION}`,
          sql`${posting.salaryConfigVersion} is not ${SALARY_CONFIG_VERSION}`,
        ),
        or(isNull(posting.closedAt), isNotNull(postingDescription.postingId)),
      ),
    )
    .orderBy(asc(posting.id))
    .limit(POSTINGS_PER_STEP);
  const [first, ...others] = rows.map(({ posting: known, text }) => {
    // What we read in the text ourselves doesn't count as the source's.
    const isOurs = known.salaryOrigin === "text";
    const columns = salaryColumns(
      isOurs
        ? { salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null }
        : known,
      text ?? "",
    );
    return db.update(posting).set(columns).where(eq(posting.id, known.id));
  });
  if (!first) return { read: 0, next: null };
  // A posting with a salary may now be the one that its job is shown from.
  const jobIds = [...new Set(rows.map((row) => row.posting.jobId))];
  await db.batch([first, ...others, ...refreshJobs(db, inList(jobIds), new Date(clock.now()))]);
  return { read: rows.length, next: rows.at(-1)?.posting.id ?? null };
}
