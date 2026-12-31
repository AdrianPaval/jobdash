import { createContext } from "react";

/** The field that has the focus, for the bar above the page. */
export type FocusedField = { label: string; length: number; max: number };
export const FieldReport = createContext<(field: FocusedField | null) => void>(() => undefined);
