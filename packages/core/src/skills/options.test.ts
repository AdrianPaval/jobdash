import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { makeActor, testCore } from "../testing/index";

test("a CV can name every skill by its label or by any other name", async () => {
  const world = testCore(env);
  const options = await world.core.as(await makeActor(world, "member")).skills.options();
  if (!options.ok) throw new Error(options.error.code);
  const { skills, roles } = options.value;
  const find = (label: string) => skills.find((one) => one.label.en === label);
  expect(find("Kubernetes")).toMatchObject({
    label: { en: "Kubernetes", it: "Kubernetes" },
    aliases: ["K8s"],
    category: "tool",
    isLanguage: false,
  });
  expect(find("Web accessibility")?.aliases).toContain("WCAG");
  expect(find("Web accessibility")?.aliases).not.toContain("Accessibilità web");
  expect(find("English")).toMatchObject({ label: { it: "Inglese" }, isLanguage: true });
  expect(roles.map(({ label }) => label)).toContainEqual({
    en: "Front-end Developer",
    it: "Sviluppatore front-end",
  });
});
