/** What an operation that can fail in expected ways returns. Bugs and outages throw instead. */
export type Result<T, Code extends string = never> =
  { ok: true; value: T } | { ok: false; error: { code: Code } };

export const ok = <T>(value: T) => ({ ok: true, value }) as const;

export const fail = <Code extends string>(code: Code) => ({ ok: false, error: { code } }) as const;
