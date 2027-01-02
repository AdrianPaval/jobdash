import type { CvSummary } from "@jobdash/core";
import Link from "next/link";
import { useTranslations } from "next-intl";

/** One level up, and nothing once the original is deleted. */
export function ClonedFrom({ source }: { source: CvSummary["clonedFrom"] }) {
  const t = useTranslations("cvs");
  if (!source) return null;
  return (
    <p className="text-meta text-mute">
      {t.rich("clonedFrom", {
        name: source.name,
        a: (chunks) => (
          <Link
            href={`/cvs/${source.id}`}
            className="inline-flex min-h-6 min-w-6 items-center font-semibold text-ink underline underline-offset-2 [overflow-wrap:anywhere] phone:min-h-8"
          >
            {chunks}
          </Link>
        ),
      })}
    </p>
  );
}
