import type { InviteListItem } from "@jobdash/core";
import { useLocale, useTranslations } from "next-intl";
import { formatTime } from "@/i18n/format-date";
import { SECTION_HEADING } from "@/ui/section-heading";
import { RevokeInvite } from "./revoke-invite";

/** Every invite and what became of it. The code of none: nobody has it any more. */
export function InviteList({ invites }: { invites: InviteListItem[] }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <section className="mt-6 max-w-[720px]">
      <h2 className={`${SECTION_HEADING} mb-2`}>{t("invites.list")}</h2>
      {invites.length === 0 ? (
        <p className="text-mute">{t("invites.none")}</p>
      ) : (
        <ul className="divide-y divide-line-soft rounded-sheet border border-line bg-sheet">
          {invites.map(({ id, role, lang, email, uses, maxUses, status, ...times }) => {
            const [created, expires] = [times.createdAt, times.expiresAt].map((date) =>
              formatTime(date, locale),
            );
            const end = status === "expired" ? "invites.expired" : "invites.expires";
            return (
              <li
                key={id}
                id={`invite-${id}`}
                className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3 target:bg-selected"
              >
                <div className="min-w-0">
                  <p>
                    <span className="font-semibold">{t(`invites.status.${status}`)}</span>
                    {" · "}
                    {t(`admin.role.${role}`)}, {t(`admin.language.${lang}`)}
                    {" · "}
                    {t("invites.uses", { uses, maxUses })}
                  </p>
                  {email && <p className="[overflow-wrap:anywhere]">{email}</p>}
                  <p className="text-meta text-mute">
                    {t("invites.created", { date: created ?? "" })}
                    {" · "}
                    {t(end, { date: expires ?? "" })}
                  </p>
                </div>
                <RevokeInvite id={id} date={created ?? ""} isOpen={status === "active"} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
