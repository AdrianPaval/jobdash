import { appendFileSync } from "node:fs";
import type { Reporter, TestCase } from "@playwright/test/reporter";

/** Lists the journeys that passed only on the second try in the CI job summary. */
export default class SummaryReporter implements Reporter {
  private readonly flaky = new Set<string>();

  onTestEnd(test: TestCase) {
    if (test.outcome() === "flaky") this.flaky.add(test.titlePath().filter(Boolean).join(" › "));
  }

  onEnd() {
    const file = process.env.GITHUB_STEP_SUMMARY;
    if (!file) return;
    const list = [...this.flaky].map((title) => `- ${title}`).join("\n");
    appendFileSync(file, `### Flaky journeys\n\n${list || "None."}\n`);
  }

  printsToStdio() {
    return false;
  }
}
