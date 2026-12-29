import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getMyCvs } from "@/server/get-my-cvs";
import { ActiveCvSelect } from "./active-cv-select";
import type { Place } from "./places";

/**
 * Which CV jobs are matched against, and the way to change it. Its texts are made here: a page may
 * give the client components in it other texts than the shell's.
 */
export async function ActiveCv({ place }: { place: Place }) {
  const [t, mine] = await Promise.all([getTranslations(), getMyCvs()]);
  const cvs = mine?.cvs ?? [];
  if (cvs.length === 0)
    return (
      <Link
        href="/cvs?new=1"
        className={`inline-flex min-h-6 items-center font-semibold underline underline-offset-2 ${place === "header" ? "text-ink" : "text-on-rail"}`}
      >
        <span className="sr-only">{t("shell.activeCv")}: </span>
        {t("shell.noCv")}
      </Link>
    );
  return (
    <ActiveCvSelect
      place={place}
      active={cvs.find(({ isActive }) => isActive)?.id ?? ""}
      options={cvs.map(({ id, name }) => ({ id, name, done: t("cvs.nowActive", { name }) }))}
      texts={{
        label: t("shell.activeCv"),
        choose: t("shell.chooseCv"),
        failed: t("shell.cvNotChanged"),
      }}
    />
  );
}
