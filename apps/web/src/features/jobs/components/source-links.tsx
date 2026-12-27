import type { Attribution, JobRow } from "@jobdash/core";
import { useTranslations } from "next-intl";
import { Fragment, type ReactNode } from "react";

export const SOURCE_LINK =
  "inline-block min-w-6 leading-6 font-semibold text-ink underline underline-offset-2";

type Props = { job: JobRow; link: (attribution: Attribution) => ReactNode };

/** "Source: Jobicy · also on Remote OK". Every source that lists a job asks to be named. */
export function SourceLinks({ job: { attribution, alsoOn }, link }: Props) {
  const t = useTranslations("jobs");
  return (
    <>
      {t("source")} {link(attribution)}
      {alsoOn.length > 0 && ` · ${t("alsoOn")} `}
      {alsoOn.map((other, n) => (
        <Fragment key={other.url}>
          {n > 0 && ", "}
          {link(other)}
        </Fragment>
      ))}
    </>
  );
}
