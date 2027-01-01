import type { posting } from "@jobdash/db/schema/jobs";
import { annualEuro, SALARY_CONFIG_VERSION } from "./annual";
import { readSalary, SALARY_PARSER_VERSION } from "./parse";

type Stated = Pick<
  typeof posting.$inferSelect,
  "salaryMin" | "salaryMax" | "salaryCurrency" | "salaryPeriod"
>;

/**
 * Everything a posting stores about its salary but the source's own words. An amount that the source gave in
 * a field comes before one in the text.
 */
export function salaryColumns(stated: Stated, text: string) {
  const { salaryMin, salaryMax, salaryCurrency, salaryPeriod } = stated;
  const versions = {
    salaryParserVersion: SALARY_PARSER_VERSION,
    salaryConfigVersion: SALARY_CONFIG_VERSION,
  };
  if (salaryMin !== null || salaryMax !== null) {
    const annual =
      salaryCurrency && salaryPeriod
        ? annualEuro({
            min: salaryMin,
            max: salaryMax,
            currency: salaryCurrency,
            period: salaryPeriod,
          })
        : null;
    return {
      ...{ salaryMin, salaryMax, salaryCurrency, salaryPeriod },
      salaryOrigin: "field" as const,
      ...{ salaryAnnualEurMin: annual?.min ?? null, salaryAnnualEurMax: annual?.max ?? null },
      ...versions,
    };
  }
  const found = readSalary(text);
  const annual = found && annualEuro(found, found.payments);
  return {
    salaryMin: found?.min ?? null,
    salaryMax: found?.max ?? null,
    salaryCurrency: found?.currency ?? null,
    salaryPeriod: found?.period ?? null,
    salaryOrigin: found && ("text" as const),
    ...{ salaryAnnualEurMin: annual?.min ?? null, salaryAnnualEurMax: annual?.max ?? null },
    ...versions,
  };
}
