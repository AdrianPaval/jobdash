/** Chromium resolves no name but localhost, so no page or component test can reach the internet. */
export const NO_INTERNET_ARGS = ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost"];
