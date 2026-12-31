import { z } from "zod";
import { ashby } from "./ashby/index";
import type { Adapter } from "./adapter";
import { companyListSchema, type Company } from "./company";
import { greenhouse } from "./greenhouse/index";
import { lever } from "./lever/index";
import { recruitee } from "./recruitee/index";
import { workable } from "./workable/index";

const ADAPTERS: Record<Company["ats"], (company: Company) => Adapter> = {
  ashby,
  greenhouse,
  lever,
  recruitee,
  workable,
};

/**
 * An adapter for each company on the list. None at all when the list can't be read: then no board is
 * read, and none counts as taken off it (`startRun`).
 */
export function boardsOf(list: unknown): Adapter[] {
  const companies = companyListSchema.safeParse(list);
  if (!companies.success) {
    console.error("The company list can't be read", z.prettifyError(companies.error));
    return [];
  }
  return companies.data.map((company) => ADAPTERS[company.ats](company));
}
