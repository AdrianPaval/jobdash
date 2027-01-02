import { buildFixtureCatalog, catalogSql } from "@jobdash/core/testing";
import { createDb } from "@jobdash/db/client";
import { removeJobs } from "./fixtures";

/** The newest first. With only React and TypeScript they score 42%, nothing (too few skills) and 33%. */
const JOBS = [
  {
    title: "Toolmaker",
    skills: ["typescript", "react", "postgresql", "agile", "english", "teamwork"],
    weight: 4.75,
  },
  { title: "Beekeeper", skills: ["git", "docker"], weight: 2 },
  { title: "Analyst", skills: ["python", "sql", "react"], weight: 3 },
];

function catalogUntilNow() {
  const now = new Date();
  return buildFixtureCatalog({ count: JOBS.length, seed: 1, now }).map((row, index) => {
    const { title = "", skills = [], weight = 0 } = JOBS[index] ?? {};
    const postedAt = new Date(now.getTime() - (index + 1) * 60 * 60 * 1000);
    return {
      ...row,
      skills,
      job: { ...row.job, skillCount: skills.length, skillWeightTotal: weight, postedAt },
      posting: { ...row.posting, title, postedAt },
      otherPosting: null,
    };
  });
}

/** Leaves only the three jobs, and nothing saved or sent. */
export async function addThreeJobs(app: Parameters<typeof removeJobs>[0]) {
  await removeJobs(app);
  await app.DB.exec(catalogSql(createDb(app.DB), catalogUntilNow()));
}
