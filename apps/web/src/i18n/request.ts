import { getRequestConfig } from "next-intl/server";
import { getLocale } from "@/server/display-settings";
import en from "../../messages/en.json";
import it from "../../messages/it.json";

/** The texts for this request, in the language of its cookie (ADR 0008). */
export default getRequestConfig(async () => {
  const locale = await getLocale();
  return { locale, messages: { en, it }[locale], timeZone: "Europe/Rome" };
});
