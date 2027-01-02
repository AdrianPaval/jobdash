import type { Template } from "./components/paper-page";

/** Of each template's page, to write on and as a thumbnail. */
export const HEADINGS: Record<Template, string> = {
  letter:
    "mx-1 mb-1.5 border-b border-line pb-1 font-letter text-[17px] leading-[1.2] font-bold text-ink",
  compact:
    "mx-1 mb-1 w-fit border-b-[1.5px] border-ink text-[11.5px] leading-[1.38] font-bold tracking-[0.06em] text-ink uppercase",
};
export const PAGE: Record<Template, string> = {
  letter: "text-[14px] leading-[1.45]",
  compact: "text-[13px] leading-[1.38]",
};
