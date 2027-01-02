import type { Cv, MarketFit } from "@jobdash/core";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { askedIn, printSaved } from "../read-cv";
import type { PrintWords } from "./paper-page";
import { StaticPage } from "./static-page";

type Props = { cv: Cv; market: MarketFit | undefined; words: PrintWords };

/**
 * A CV's first page, as small as a stamp. A picture to know the CV by, so it is hidden from screen
 * readers, and it is made of HTML: the list must not load the PDF code.
 */
export function CvThumbnail({ cv, market, words }: Props) {
  const t = useTranslations("cvs.repair");
  return (
    <div
      aria-hidden
      className="h-[136px] w-24 overflow-hidden rounded-hair border border-line select-none phone:h-[91px] phone:w-16"
    >
      {cv.content ? (
        <div
          lang={cv.language}
          className="pointer-events-none h-[1103px] [text-rendering:geometricPrecision] w-[780px] overflow-hidden [zoom:0.1206] phone:[zoom:0.0795]"
        >
          <StaticPage
            cv={printSaved(cv, askedIn(market), words)}
            template={cv.template}
            words={words}
          />
        </div>
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-1 bg-ground p-1 text-center text-tag font-bold text-mute">
          <CircleAlert size={16} />
          {t("tag")}
        </div>
      )}
    </div>
  );
}
