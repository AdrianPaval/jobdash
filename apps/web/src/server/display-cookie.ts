const ONE_YEAR_S = 365 * 24 * 60 * 60;

/** How the language and the theme are kept. */
export const displayCookie = (secure: boolean) =>
  ({ httpOnly: true, maxAge: ONE_YEAR_S, path: "/", sameSite: "lax", secure }) as const;
