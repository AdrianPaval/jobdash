import type { ReactNode } from "react";

type Props = {
  title: string;
  text: string;
  /** Goes above the title. */
  mark?: ReactNode;
  /** Goes under the text, such as a few points. */
  more?: ReactNode;
  /** Ways out, if there are any. */
  children?: ReactNode;
};

/** What a page shows while it has nothing to list. */
export function EmptyState({ title, text, mark, more, children }: Props) {
  return (
    <div className="max-w-[720px] rounded-sheet border border-line bg-sheet px-5 py-8 md:px-[26px]">
      {mark && <div className="mb-3">{mark}</div>}
      <h2 className="mb-1 font-display text-[17px] leading-[1.2] font-bold">{title}</h2>
      <p className="max-w-[65ch] text-pretty text-mute">{text}</p>
      {more}
      {children && <div className="mt-3.5 flex flex-wrap gap-2.5">{children}</div>}
    </div>
  );
}
