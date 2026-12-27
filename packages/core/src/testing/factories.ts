import { user, type Role } from "@jobdash/db/schema/auth";
import type { Actor } from "../access/index";
import type { Deps } from "../create-core";
import type { NormalizedPosting } from "../ingest/normalized-posting";

type World = Pick<Deps, "db" | "clock" | "ids">;

/** A user row. Better Auth writes real ones, so `core` has no operation for it. */
export async function makeUser({ db, clock, ids }: World, values: { role?: Role } = {}) {
  const id = ids.new();
  const now = new Date(clock.now());
  const [row] = await db
    .insert(user)
    .values({ id, name: id, email: `${id}@example.com`, createdAt: now, updatedAt: now, ...values })
    .returning();
  if (!row) throw new Error("The user wasn't created");
  return row;
}

/** A user who has just signed in, the owner with a code. */
export async function makeActor(world: World, role: Role = "user"): Promise<Actor> {
  const { id } = await makeUser(world, { role });
  return { userId: id, role, twoFactorPassed: true, signedInAt: new Date(world.clock.now()) };
}

let postings = 0;

/** A posting as an adapter hands it over, all fictional. */
export function makePosting(values: Partial<NormalizedPosting> = {}): NormalizedPosting {
  const id = `posting-${++postings}`;
  return {
    sourceId: id,
    title: "Software Engineer",
    companyName: "Fiordo",
    category: "software",
    url: `https://source.example/jobs/${id}`,
    applyUrl: `https://source.example/jobs/${id}/apply`,
    descriptionHtml: "<p>We build boats.</p>",
    hasFullDescription: true,
    workMode: "remote",
    eligibleCountries: [],
    locationText: "Anywhere",
    city: null,
    country: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    salaryText: null,
    postedAt: new Date("2026-06-14T08:00:00Z"),
    expiresAt: null,
    ...values,
  };
}
