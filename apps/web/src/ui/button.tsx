import type { ComponentProps } from "react";

const VARIANTS = {
  ink: "border-button-ink bg-button-ink text-on-button-ink enabled:hover:border-button-ink-hover enabled:hover:bg-button-ink-hover",
  next: "border-postal-yellow bg-postal-yellow text-on-yellow enabled:hover:brightness-96",
  secondary: "border-line bg-sheet text-ink enabled:hover:bg-hover",
  ghost: "border-transparent bg-transparent text-ink enabled:hover:bg-hover",
};
const SIZES = {
  normal: "px-3.5 py-2 font-bold",
  small: "px-2 py-1 font-semibold",
};

type Props = ComponentProps<"button"> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
};

const SHAPE =
  "inline-flex items-center justify-center gap-[7px] rounded-control border text-row-title whitespace-nowrap";

/** Sends a form only with `type="submit"`. `next` is yellow, for the next action only. */
export function Button({
  variant = "secondary",
  size = "normal",
  className = "",
  ...props
}: Props) {
  return (
    <button
      type="button"
      className={`${SHAPE} disabled:opacity-60 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    />
  );
}

const LINK_VARIANTS = {
  ink: "border-button-ink bg-button-ink text-on-button-ink hover:border-button-ink-hover hover:bg-button-ink-hover",
  secondary: "border-line bg-sheet text-ink hover:bg-hover",
};
type LinkLook = {
  size?: keyof typeof SIZES | undefined;
  className?: string | undefined;
  variant?: keyof typeof LINK_VARIANTS | undefined;
};

/** The look of a button, for a link of another kind. */
export const buttonClass = ({
  size = "normal",
  className = "",
  variant = "secondary",
}: LinkLook = {}) => `${SHAPE} ${LINK_VARIANTS[variant]} ${SIZES[size]} ${className}`;

/** A link that looks like a secondary button, for what opens another page. */
export function ButtonLink({ size, className, ...props }: ComponentProps<"a"> & LinkLook) {
  return <a className={buttonClass({ size, className })} {...props} />;
}
