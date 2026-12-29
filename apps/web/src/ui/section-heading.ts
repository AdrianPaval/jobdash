/** The heading of a part of a page. Without an outline, because some take the focus when they appear. */
export const SECTION_HEADING = "font-display text-[17px] leading-[1.2] font-bold outline-none";

/** A `ref` that moves the focus to a heading that has just appeared. One function, so React calls it once. */
export const focusOnArrival = (heading: HTMLElement | null) => heading?.focus();
