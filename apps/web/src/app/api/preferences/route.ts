import { cookies } from "next/headers";
import { preferencesSchema } from "@/features/preferences/schemas";
import { getVars } from "@/env";

const ONE_YEAR = 365 * 24 * 60 * 60; // in seconds

/**
 * Saves the language or the theme in a cookie. Not a Server Function, because the sign-in page needs
 * it too and those all need a signed-in user. Not set by a script either: Safari deletes such a
 * cookie after 7 days.
 */
export async function POST(request: Request) {
  const body = preferencesSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response(null, { status: 400 });
  const jar = await cookies();
  for (const name of ["locale", "theme"] as const) {
    const value = body.data[name];
    if (!value) continue;
    jar.set(name, value, {
      httpOnly: true,
      maxAge: ONE_YEAR,
      path: "/",
      sameSite: "lax",
      secure: getVars().APP_ENV !== "local",
    });
  }
  return new Response(null, { status: 204 });
}
