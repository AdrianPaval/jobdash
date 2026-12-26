import { http, HttpResponse } from "msw";

/** GitHub's OAuth answers, as the real API gives them for a user with a verified email. */
export const fakeGitHub = (email: string) => [
  http.post("https://github.com/login/oauth/access_token", () =>
    HttpResponse.json({ access_token: "gho_test", token_type: "bearer", scope: "" }),
  ),
  http.get("https://api.github.com/user", () =>
    HttpResponse.json({ id: 1, login: "someone", name: "Someone", email }),
  ),
  http.get("https://api.github.com/user/emails", () =>
    HttpResponse.json([{ email, primary: true, verified: true, visibility: null }]),
  ),
];
