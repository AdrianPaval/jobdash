/** What a page shows while it has nothing to list. */
export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="max-w-[720px] rounded-sheet border border-line bg-sheet px-5 py-8 md:px-[26px]">
      <h2 className="mb-1 font-display text-[17px] leading-[1.2] font-bold">{title}</h2>
      <p className="max-w-[65ch] text-pretty text-mute">{text}</p>
    </div>
  );
}
