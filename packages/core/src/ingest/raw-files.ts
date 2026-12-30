/** Where a source's raw answers are kept. The bucket deletes `raw/` after 14 days. */
export const rawFolderOf = (sourceKey: string) => `raw/${sourceKey}/`;
