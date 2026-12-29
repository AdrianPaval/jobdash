/** Which jobs a user looks at. Both on: remote jobs open to Italy. Both off: Global. */
export type Scope = { remote: boolean; italy: boolean };

export const DEFAULT_SCOPE: Scope = { remote: true, italy: true };
