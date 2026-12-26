/**
 * Database errors carry the query's values: emails, session tokens, password hashes. Everything
 * Better Auth logs goes through here, so none of them reach the logs.
 */
const withoutValues = (message: string) => (message.split(/\bparams:/)[0] ?? "").trim();

export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return "Unknown error";
  const cause = error.cause ? ` (${describeError(error.cause)})` : "";
  return `${error.name}: ${withoutValues(error.message)}${cause}`;
}

type Level = "debug" | "info" | "warn" | "error";

/** Better Auth's logger. It ignores the extra arguments, which hold whole error objects. */
export function logSafely(level: Level, message: string) {
  console[level](`Better Auth: ${withoutValues(message)}`);
}
