import { useTranslations } from "next-intl";

const SLOTS = { cell: "h-[11px] w-[18px]", figure: "h-[26px] w-[44px]" };

/** Stands in for a number that comes from too few jobs. The number itself never gets here. */
export function ThinMark({ n, size = "cell" }: { n: number; size?: keyof typeof SLOTS }) {
  const t = useTranslations("insights");
  const text = t("tooFew", { n });
  return (
    <span
      title={size === "cell" ? text : undefined}
      className="inline-flex items-center gap-2 text-label font-semibold text-mute"
    >
      <span
        aria-hidden
        className={`inline-block flex-none rounded-tag border-[1.5px] border-dashed border-mute ${SLOTS[size]}`}
      />
      <span className={size === "cell" ? "sr-only" : ""}>{text}</span>
    </span>
  );
}
