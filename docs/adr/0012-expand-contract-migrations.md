# 0012. Expand → contract migrations with a pre-migration restore point

- Status: Accepted
- Date: 2026-12-23

## Context

During a deploy, old and new Worker versions briefly run side by side, and migrations are applied before the new code is live. D1 has no transactional DDL rollback; Time Travel restores are destructive but return an undo bookmark. Source: [research 01 §3](../planning/research/01-cloudflare-nextjs-platform.md).

## Decision

- **Expand → contract:** each deploy's migrations are additive only. Drops and renames land in a later deploy, once no deployed code uses the old shape.
- Before applying production migrations, CI **records a Time Travel bookmark** and prints it in the job log as the restore point.

## Alternatives considered

- **Free-form migrations.** Rejected: a drop or rename can break the still-running old version mid-deploy.

## Consequences

- Renames take two deploys.
- Recovery means restoring to the logged bookmark.
