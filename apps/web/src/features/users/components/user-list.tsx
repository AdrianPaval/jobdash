import type { UserListItem } from "@jobdash/core";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { formatDate, formatTime } from "@/i18n/format-date";
import { formatDollars } from "@/i18n/format-dollars";
import { UserActions } from "./user-actions";

/** Everyone who joined: who they are, never what they made (ADR 0021). */
export function UserList({ users, headingId }: { users: UserListItem[]; headingId: string }) {
  const t = useTranslations();
  const locale = useLocale();
  if (users.length === 0) return <p className="text-mute">{t("users.none")}</p>;
  return (
    <ul className="max-w-[720px] divide-y divide-line-soft rounded-sheet border border-line bg-sheet">
      {users.map(
        ({ id, email, role, isBanned, createdAt, lastActiveAt, deletesOn, invite, aiSpending }) => (
          <li key={id} className="px-4 py-3">
            <h2 className="text-row-title font-semibold [overflow-wrap:anywhere]">{email}</h2>
            <p>
              {t(`admin.role.${role}`)}
              {isBanned && <span className="font-semibold"> · {t("users.banned")}</span>}
            </p>
            <p className="text-meta text-mute">
              {t("users.joined", { date: formatDate(createdAt, locale) })}
              {" · "}
              {lastActiveAt
                ? t("users.lastActive", { date: formatDate(lastActiveAt, locale) })
                : t("users.neverActive")}
              {deletesOn && ` · ${t("users.deletesOn", { date: formatDate(deletesOn, locale) })}`}
              {invite && (
                <>
                  {" · "}
                  <Link
                    href={`/admin/invites#invite-${invite.id}`}
                    className="inline-block min-h-6 underline underline-offset-2"
                  >
                    {t("users.invite", { date: formatTime(invite.createdAt, locale) })}
                  </Link>
                </>
              )}
            </p>
            <p className="text-meta text-mute">
              {t("users.aiSpending", {
                day: formatDollars(aiSpending.day, locale),
                month: formatDollars(aiSpending.month, locale),
              })}
            </p>
            <UserActions {...{ id, email, role, isBanned, headingId }} />
          </li>
        ),
      )}
    </ul>
  );
}
