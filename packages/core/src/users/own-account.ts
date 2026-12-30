import type { Db } from "@jobdash/db/client";
import { account, session, user } from "@jobdash/db/schema/auth";
import { and, asc, eq, exists, isNotNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Deps } from "../create-core";
import { purgeUser } from "./purge";

/** The ways a user can sign in. */
export type SignInMethods = { hasPassword: boolean; hasGitHub: boolean; hasTwoFactor: boolean };

const PASSWORD = "credential"; // Better Auth's name for it
const GITHUB = "github";

export async function readSignInMethods(db: Db, userId: string): Promise<SignInMethods> {
  const [accounts, [found]] = await db.batch([
    db.select({ provider: account.providerId }).from(account).where(eq(account.userId, userId)),
    db.select({ twoFactor: user.twoFactorEnabled }).from(user).where(eq(user.id, userId)),
  ]);
  const has = (wanted: string) => accounts.some(({ provider }) => provider === wanted);
  return {
    hasPassword: has(PASSWORD),
    hasGitHub: has(GITHUB),
    hasTwoFactor: found?.twoFactor === true,
  };
}

/** Never the last way in: the statement that removes it also checks that there is a password. */
export async function unlinkGitHub(db: Db, userId: string) {
  const other = alias(account, "other");
  const hasPassword = exists(
    db
      .select({ one: sql`1` })
      .from(other)
      .where(
        and(eq(other.userId, userId), eq(other.providerId, PASSWORD), isNotNull(other.password)),
      ),
  );
  const { meta } = await db
    .delete(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, GITHUB), hasPassword));
  return meta.changes > 0;
}

/**
 * Deletes the user's own account when the email they typed is theirs. The owner can't: nobody could run
 * the app after that. The role is asked anew, in the statement that deletes.
 */
export const deleteOwnAccount = (deps: Deps, userId: string, email: string) =>
  purgeUser(
    deps,
    userId,
    and(ne(user.role, "admin"), sql`lower(${user.email}) = ${email.trim().toLowerCase()}`),
  );

/** Who the user is and how they sign in, for the data export. Keys and hashes stay out. */
export async function exportUser(db: Db, userId: string) {
  const [[found], methods, sessions] = await db.batch([
    db
      .select({
        email: user.email,
        emailVerified: user.emailVerified,
        name: user.name,
        role: user.role,
        hasTwoFactor: user.twoFactorEnabled,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        lastActiveAt: user.lastActiveAt,
        demoDataVersion: user.sandboxSeedVersion,
        welcomeDismissedAt: user.welcomeDismissedAt,
        lastSandboxResetOn: user.sandboxResetsOn,
      })
      .from(user)
      .where(eq(user.id, userId)),
    db
      .select({
        provider: account.providerId,
        accountId: account.accountId,
        createdAt: account.createdAt,
        updatedAt: account.updatedAt,
      })
      .from(account)
      .where(eq(account.userId, userId))
      .orderBy(asc(account.createdAt), asc(account.id)),
    db
      .select({
        ipAddress: session.ipAddress,
        browser: session.userAgent,
        passedTwoFactor: session.twoFactorPassed,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        expiresAt: session.expiresAt,
      })
      .from(session)
      .where(eq(session.userId, userId))
      .orderBy(asc(session.createdAt), asc(session.id)),
  ]);
  const { role, ...rest } = found ?? { role: "user" as const };
  return {
    account: {
      ...rest,
      role: ({ admin: "owner", member: "member", user: "guest" } as const)[role],
    },
    signInMethods: methods.map(({ provider, accountId, ...times }) =>
      provider === PASSWORD
        ? { type: "password", ...times }
        : { type: provider, accountNumber: accountId, ...times },
    ),
    sessions,
  };
}
