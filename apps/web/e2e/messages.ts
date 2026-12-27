import en from "../messages/en.json" with { type: "json" };
import it from "../messages/it.json" with { type: "json" };

/** The app's texts, for finding things on a page by what they say. */
export const messages = { en, it };
export type Messages = typeof en;
