Type: grilling
Status: open
Assignee:
Blocked by:
Map: ../map.md

# Choose the app's name and domain

> Deferred by the owner on 2026-12-25. It doesn't block building: only the first real invite, in build ticket [1.12](https://github.com/AdrianPaval/jobdash/issues/16), needs the answer.

## Question

What is the app called, and at which domain does it live?

**Until then:**
- the app shows the working name "Jobdash", read from one constant;
- production runs on its free `workers.dev` address, read from one setting;
- `jobdash` stays the internal name for good (`@jobdash/*` packages, Cloudflare resources, the `jobdash-export` format), so choosing a name never means renaming code.

**What changing it takes later:** the name constant and wordmark, the domain on the production Worker, the sign-in base URL, and the GitHub sign-in callback.

**Why before the first invite:** links and accounts made on the temporary address would have to move, and the address is what recruiters see.

**Suggested so far, none chosen:** Affranca, Mittente, Recapito, Fermoposta, Raccomandata. On 2026-12-25 the `.app` address of each showed no registration. No trademark search was done.
