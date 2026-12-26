import type { Role } from "@jobdash/core";
import { TOTP, URI } from "otpauth";

/** The code an authenticator app shows now for an `otpauth://` address. */
export function totp(uri: string) {
  const key = URI.parse(uri);
  if (!(key instanceof TOTP)) throw new Error("Not a TOTP address");
  return key.generate();
}

export const PASSWORD = "correct-horse-battery";

/** A user with a password, written straight to the database because nobody can sign up. */
export async function addUser(
  { DB }: { DB: D1Database },
  passwordHash: string,
  email: string,
  role: Role = "user",
) {
  const id = `id-of-${email}`;
  const now = Date.now();
  await DB.batch([
    DB.prepare(
      "INSERT INTO user (id, name, email, role, created_at, updated_at) VALUES (?1, 'Test', ?2, ?3, ?4, ?4)",
    ).bind(id, email, role, now),
    DB.prepare(
      "INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES (?1, ?2, 'credential', ?2, ?3, ?4, ?4)",
    ).bind(`account-${id}`, id, passwordHash, now),
  ]);
  return id;
}
