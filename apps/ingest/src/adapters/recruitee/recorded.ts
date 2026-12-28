import { datesFor } from "../recorded-dates";
import pontileStudio from "./fixtures/pontile-studio.json";

export function recorded(slug: string, now: number) {
  const move = datesFor(now);
  /** In the board's own format. */
  const moved = (date: string) =>
    move(date).toISOString().replace("T", " ").replace(".000Z", " UTC");
  return slug === "pontile-studio"
    ? {
        offers: pontileStudio.offers.map((offer) => ({
          ...offer,
          published_at: moved(offer.published_at),
          close_at: offer.close_at && moved(offer.close_at),
        })),
      }
    : undefined;
}
