import { useContext, type ComponentProps } from "react";
import { FieldReport } from "./field-report";

type Props = Pick<
  ComponentProps<"textarea">,
  "id" | "autoComplete" | "inputMode" | "aria-invalid" | "aria-describedby" | "onBlur" | "onKeyDown"
> & {
  label: string;
  value: string;
  max: number;
  /** Takes line breaks. In any other field Enter does nothing, and a pasted break is a space. */
  isLong?: boolean;
  onChange: (value: string) => void;
  /** Its place and its type. */
  className?: string;
};

/**
 * Text that is written on the page itself. It is as big as what is in it: the box around it holds the
 * same text, unseen, and the field lies over that. So it grows in every browser, also in one without
 * `field-sizing`.
 */
export function PaperField({
  label,
  value,
  max,
  isLong = false,
  onChange,
  className = "",
  onBlur,
  onKeyDown,
  ...field
}: Props) {
  const report = useContext(FieldReport);
  const tell = (text: string) => {
    report({ label, length: text.length, max });
  };
  return (
    <span
      data-text={value || label}
      className={`relative inline-block min-h-6 max-w-full min-w-6 rounded-hair px-1 py-0.5 align-top [overflow-wrap:anywhere] whitespace-pre-wrap before:invisible before:content-[attr(data-text)] after:content-["\\200b"] ${className}`}
    >
      <textarea
        aria-label={label}
        placeholder={label}
        rows={1}
        maxLength={max}
        value={value}
        onChange={({ target }) => {
          const typed = isLong ? target.value : target.value.replace(/\s*\n\s*/g, " ");
          tell(typed);
          onChange(typed);
        }}
        onFocus={() => {
          tell(value);
        }}
        onBlur={(event) => {
          report(null);
          onBlur?.(event);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !isLong && !event.nativeEvent.isComposing)
            event.preventDefault();
          onKeyDown?.(event);
        }}
        className="absolute inset-0 size-full scroll-mt-20 resize-none overflow-hidden rounded-hair bg-transparent px-1 py-0.5 [overflow-wrap:anywhere] whitespace-pre-wrap placeholder:text-mute hover:bg-hover hover:outline-1 hover:outline-line focus-visible:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus aria-invalid:outline-1 aria-invalid:outline-ink aria-invalid:outline-dashed aria-invalid:focus-visible:outline-2 aria-invalid:focus-visible:outline-solid"
        {...field}
      />
    </span>
  );
}
