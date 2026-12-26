import "server-only";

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

/** Better Auth's logger, which sometimes gets an error as the message. It ignores the extra arguments, which hold whole error objects. */
export function logSafely(level: Level, message: unknown) {
  const text = typeof message === "string" ? withoutValues(message) : describeError(message);
  console[level](`Better Auth: ${text}`);
}
