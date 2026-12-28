import type { Company } from "../src/adapters/company";

/**
 * The company list everywhere but in production, where a run reads the recorded boards: no invented job
 * may stand under the name of a real company. None of these exist.
 */
export const fictionalCompanies: Company[] = [
  {
    ats: "ashby",
    slug: "velaria",
    name: "Velaria",
    domain: "velaria.example",
    addedAt: "2026-06-15",
  },
  {
    ats: "ashby",
    slug: "mosaico",
    name: "Mosaico",
    domain: "mosaico.example",
    addedAt: "2026-06-15",
  },
  {
    ats: "greenhouse",
    slug: "fiordo",
    name: "Fiordo",
    domain: "fiordo.example",
    addedAt: "2026-06-15",
  },
  {
    ats: "lever",
    slug: "cantiere-nove",
    name: "Cantiere Nove",
    hostRegion: "eu",
    domain: "cantierenove.example",
    addedAt: "2026-06-15",
  },
  {
    ats: "recruitee",
    slug: "pontile-studio",
    name: "Pontile Studio",
    domain: "pontilestudio.example",
    addedAt: "2026-06-15",
  },
  {
    ats: "workable",
    slug: "altopiano",
    name: "Altopiano",
    domain: "altopiano.example",
    addedAt: "2026-06-15",
  },
];
