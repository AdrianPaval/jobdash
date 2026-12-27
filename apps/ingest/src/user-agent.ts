/** So a source can see who is asking (ADR 0016). A script that asks one uses it too. */
export const userAgent = (appUrl: string) => `JobDashboard/1.0 (+${appUrl})`;
