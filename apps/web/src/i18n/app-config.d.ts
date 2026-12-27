import type messages from "../../messages/en.json";
import type { Locale as AppLocale } from "../features/display/options";

/** Types every message key and the language. */
declare module "next-intl" {
  interface AppConfig {
    Locale: AppLocale;
    Messages: typeof messages;
  }
}
