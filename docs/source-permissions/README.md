# Permissions to read a source

Some sources may be read only with a written permission ([ADR 0019](../adr/0019-additional-job-sources.md)). Each permission we have gets a file here, `<source>.md`, with:

- the date;
- who gave it, as a role or a department, never a person's name or address;
- what they allowed, in their words, and any condition.

Then name the file as the source's `record` in `packages/core/src/sources/rules.ts`. Until it has one, no run reads the source and the owner can't switch it on. If a permission is withdrawn, set `record` back to `null`, deploy, and purge the source on the owner's page if its terms ask for that.

None yet: Adzuna, 4dayweek.io and Remotive wait for theirs.
