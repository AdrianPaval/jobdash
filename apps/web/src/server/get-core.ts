import "server-only";
import { createCore } from "@jobdash/core";
import { getDeps } from "./get-deps";

/** Builds the core for the current request. */
export const getCore = () => createCore(getDeps());
