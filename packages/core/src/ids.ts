/** New IDs for user-owned rows. Random, so nobody can guess one from an address. */
export type Ids = { new: () => string };

export const randomIds: Ids = { new: () => crypto.randomUUID() };
