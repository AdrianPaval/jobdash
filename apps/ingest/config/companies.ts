import type { Company } from "../src/adapters/company";

/**
 * The companies whose own job boards we read, in production only (ADR 0019). Only the owner adds one:
 * a line here, then `pnpm sources:validate-board <ats>:<slug>`. A company taken off the list loses its
 * open jobs at the next run. To stop reading a board and keep its jobs for now, switch its source off.
 */
export const companies: Company[] = [
  {
    ats: "ashby",
    slug: "satispay",
    name: "Satispay",
    domain: "satispay.com",
    addedAt: "2026-12-27",
  },
  { ats: "ashby", slug: "mollie", name: "Mollie", domain: "mollie.com", addedAt: "2026-12-27" },
  { ats: "ashby", slug: "qonto", name: "Qonto", domain: "qonto.com", addedAt: "2026-12-27" },
  { ats: "ashby", slug: "docebo", name: "Docebo", domain: "docebo.com", addedAt: "2026-12-27" },
  {
    ats: "lever",
    slug: "prima",
    name: "Prima",
    hostRegion: "eu",
    domain: "prima.it",
    addedAt: "2026-12-27",
  },
  {
    ats: "greenhouse",
    slug: "datadog",
    name: "Datadog",
    domain: "datadoghq.com",
    addedAt: "2026-12-27",
  },
  {
    ats: "workable",
    slug: "moneyfarm",
    name: "Moneyfarm",
    domain: "moneyfarm.com",
    addedAt: "2026-12-28",
  },
  {
    ats: "workable",
    slug: "trustfull-1",
    name: "Trustfull",
    domain: "trustfull.com",
    addedAt: "2026-12-28",
  },
  {
    ats: "workable",
    slug: "webranking",
    name: "Webranking",
    domain: "webranking.com",
    addedAt: "2026-12-28",
  },
  {
    ats: "recruitee",
    slug: "miaplatform",
    name: "Mia-Platform",
    domain: "mia-platform.eu",
    addedAt: "2026-12-28",
  },
];
