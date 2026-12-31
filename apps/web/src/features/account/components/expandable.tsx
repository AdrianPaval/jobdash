"use client";

import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { Expandable as Plain } from "@/ui/expandable";

/** The same, with this page's word for Cancel. */
export const Expandable = (props: Omit<ComponentProps<typeof Plain>, "cancel">) => (
  <Plain {...props} cancel={useTranslations("accountSettings")("cancel")} />
);
