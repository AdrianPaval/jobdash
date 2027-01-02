import { application } from "@jobdash/db/schema/application";
import { account, user, type Role } from "@jobdash/db/schema/auth";
import { cvSkill } from "@jobdash/db/schema/cv";
import { role, skill } from "@jobdash/db/schema/skills";
import { eq, sql } from "drizzle-orm";
import type { Actor } from "../access/index";
import type { Deps } from "../create-core";
import type { NormalizedPosting } from "../ingest/normalized-posting";
import type { TestCore } from "./test-core";

type World = Pick<Deps, "db" | "clock" | "ids">;

/** A user row. Better Auth writes real ones, so `core` has no operation for it. */
export async function makeUser(
  { db, clock, ids }: World,
  values: { id?: string; role?: Role } = {},
) {
  const { id } = { id: ids.new(), ...values };
  const now = new Date(clock.now());
  const [row] = await db
    .insert(user)
    .values({ id, name: id, email: `${id}@example.com`, createdAt: now, updatedAt: now, ...values })
    .returning();
  if (!row) throw new Error("The user wasn't created");
  return row;
}

/** Changes a user from outside, as Better Auth or the owner would. */
export async function changeUser(
  { db }: Pick<Deps, "db">,
  id: string,
  change: Partial<Pick<typeof user.$inferInsert, "role" | "lastActiveAt" | "sandboxSeedVersion">>,
) {
  await db.update(user).set(change).where(eq(user.id, id));
}

/** Which version of the demo data a guest has. */
export async function seedVersionOf({ db }: Pick<Deps, "db">, id: string) {
  const [row] = await db
    .select({ version: user.sandboxSeedVersion })
    .from(user)
    .where(eq(user.id, id));
  return row?.version;
}

/** A way for them to sign in. */
export async function addAccount(
  { db, clock, ids }: World,
  userId: string,
  providerId: "credential" | "github" = "credential",
) {
  const now = new Date(clock.now());
  const isPassword = providerId === "credential";
  await db.insert(account).values({
    ...{
      id: ids.new(),
      accountId: isPassword ? userId : `number-of-${userId}`,
      providerId,
      userId,
    },
    password: isPassword ? "password-hash" : null,
    ...{ createdAt: now, updatedAt: now },
  });
}

/** A user who has just signed in, the owner with a code. */
export async function makeActor(world: World, role: Role = "user"): Promise<Actor> {
  const { id } = await makeUser(world, { role });
  return { userId: id, role, twoFactorPassed: true, signedInAt: new Date(world.clock.now()) };
}

/** The owner, signed in. A database has only one, so every test of a file shares it. */
export async function makeOwner(world: World): Promise<Actor> {
  const [owner] = await world.db.select().from(user).where(eq(user.role, "admin"));
  if (!owner) return makeActor(world, "admin");
  const signedInAt = new Date(world.clock.now());
  return { userId: owner.id, role: "admin", twoFactorPassed: true, signedInAt };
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

type CvValues = {
  name?: string;
  language?: "en" | "it";
  /** By their slugs in the curated list. More than a CV may hold is fine: this skips the limit. */
  skills?: string[];
};

/** A CV of this user's, made as the form makes it. Their first one is active. */
export async function makeCv(world: TestCore, actor: Actor, values: CvValues = {}) {
  const { name = "Demo CV", language = "en", skills = [] } = values;
  const made = await world.core.as(actor).cv.create({ name, language, targetRoleId: null });
  if (!made.ok) throw new Error(made.error.code);
  const { id } = made.value;
  await world.db
    .insert(cvSkill)
    .select(
      sql`select ${id}, ${skill.id}, null, null from ${skill} where ${skill.slug} in (select value from json_each(${JSON.stringify(skills)}))`,
    );
  return id;
}

/** The ids of curated skills, in the order of these slugs. */
export async function skillIds({ db }: World, ...slugs: string[]) {
  const rows = await db.select({ id: skill.id, slug: skill.slug }).from(skill);
  return slugs.map((slug) => {
    const found = rows.find((row) => row.slug === slug);
    if (!found) throw new Error(`No skill "${slug}"`);
    return found.id;
  });
}

export async function roleId({ db }: World, slug: string) {
  const [found] = await db.select({ id: role.id }).from(role).where(eq(role.slug, slug));
  if (!found) throw new Error(`No role "${slug}"`);
  return found.id;
}

type ExternalValues = Partial<
  Pick<
    typeof application.$inferInsert,
    "externalTitle" | "externalCompany" | "externalUrl" | "externalClosedOn"
  >
>;

/** A saved job that isn't in our data. Until issue #30, users can't add one. */
export async function makeExternal(world: World, actor: Actor, values: ExternalValues = {}) {
  const id = world.ids.new();
  const now = new Date(world.clock.now());
  await world.db.insert(application).values({
    id,
    userId: actor.userId,
    externalTitle: "Lighthouse Engineer",
    externalCompany: "Fiordo",
    status: "saved",
    sortOrder: sql`(select coalesce(max(${application.sortOrder}), 0) + 1 from ${application} where ${application.userId} = ${actor.userId})`,
    createdAt: now,
    updatedAt: now,
    ...values,
  });
  return id;
}
