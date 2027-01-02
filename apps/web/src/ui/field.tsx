import { useId, type ComponentProps, type ReactNode } from "react";

const CONTROL =
  "mt-1 block w-full rounded-control border border-mute bg-sheet px-3 py-[9px] font-normal text-ink focus-visible:border-focus focus-visible:outline-1 focus-visible:outline-offset-0 disabled:opacity-60 aria-invalid:border-dashed aria-invalid:border-ink";

type Labels = {
  label: string;
  help?: string | undefined;
  /** What is wrong with the value. It takes the place of the help. */
  error?: string | undefined;
};

function Labelled({
  label,
  help,
  error,
  children,
}: Labels & { children: (helpId: string | undefined) => ReactNode }) {
  const helpId = useId();
  return (
    <div>
      <label className="block font-semibold">
        {label}
        {children((error ?? help) && helpId)}
      </label>
      {(error ?? help) && (
        <p id={helpId} className={`mt-1 text-meta ${error ? "font-semibold" : "text-mute"}`}>
          {error ?? help}
        </p>
      )}
    </div>
  );
}

/** A labelled text field, with an optional line of help below it. */
export function Field({ label, help, error, ...input }: ComponentProps<"input"> & Labels) {
  return (
    <Labelled label={label} help={help} error={error}>
      {(helpId) => (
        <input
          className={CONTROL}
          aria-describedby={helpId}
          aria-invalid={error ? true : undefined}
          {...input}
        />
      )}
    </Labelled>
  );
}

/** A labelled choice from a list: the browser's own control. */
export function SelectField({ label, help, ...select }: ComponentProps<"select"> & Labels) {
  return (
    <Labelled label={label} help={help}>
      {(helpId) => <select className={CONTROL} aria-describedby={helpId} {...select} />}
    </Labelled>
  );
}
