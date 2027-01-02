"use client";

import { useSyncExternalStore } from "react";
import { localDay } from "./calendar";

const never = () => () => undefined;

/** The day on the user's own calendar. Until the browser takes over it is `serverDay`. */
export const useToday = (serverDay: string) =>
  useSyncExternalStore(
    never,
    () => localDay(),
    () => serverDay,
  );
