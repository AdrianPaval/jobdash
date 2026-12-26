/** Answers GitHub's OAuth calls like the real API does for a user with a verified email. */
export function fakeGitHub(email: string) {
  const real = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url === "https://github.com/login/oauth/access_token")
      return Promise.resolve(
        Response.json({ access_token: "gho_test", token_type: "bearer", scope: "" }),
      );
    if (url === "https://api.github.com/user")
      return Promise.resolve(Response.json({ id: 1, login: "someone", name: "Someone", email }));
    if (url === "https://api.github.com/user/emails")
      return Promise.resolve(
        Response.json([{ email, primary: true, verified: true, visibility: null }]),
      );
    return real(input, init);
  };
  return () => {
    globalThis.fetch = real;
  };
}
