"use client";

import type { ComponentProps } from "react";
import { MarkSent } from "./mark-sent";

/** "Mark as sent" on the job's own page. The button goes, so the focus moves to the page's title. */
export const MarkSentHere = ({
  titleId,
  ...props
}: Omit<ComponentProps<typeof MarkSent>, "onSent"> & { titleId: string }) => (
  <MarkSent
    {...props}
    onSent={() => {
      document.getElementById(titleId)?.focus();
    }}
  />
);
