import { cookies } from "next/headers";
import { displaySettingSchema } from "@/features/display/schemas";
import { getVars } from "@/env";
import { displayCookie } from "@/server/display-cookie";

/**
 * Saves the language or the theme in a cookie. Not a Server Function, because the sign-in page needs
 * it too and those all need a signed-in user. Not set by a script either: Safari deletes such a
 * cookie after 7 days.
 */
export async function POST(request: Request) {
  const body = displaySettingSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response(null, { status: 400 });
  const jar = await cookies();
  for (const [name, value] of Object.entries(body.data))
    jar.set(name, value, displayCookie(getVars().APP_ENV !== "local"));
  return new Response(null, { status: 204 });
}
