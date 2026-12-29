// Next's build replaces `process.env.…` in its own code, such as `next/link`. Here nothing does.
(globalThis as { process?: unknown }).process ??= { env: {} };
