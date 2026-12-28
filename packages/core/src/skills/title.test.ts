import { expect, test } from "vitest";
import { createDictionary } from "./match";
import { roleIn, seniorityIn } from "./title";

const roles = createDictionary(
  Object.entries({
    software: ["Software Engineer", "Developer", "Sviluppatore"],
    backend: ["Back-end Engineer", "Back-end Developer", "Sviluppatore back end"],
    data: ["Data Engineer"],
    security: ["Security Analyst"],
  }).flatMap(([id, names]) => names.map((alias) => ({ id, alias }))),
);

test.each([
  ["Senior Back-End Engineer", "backend"],
  ["Sviluppatore Back End Java", "backend"],
  ["Sviluppatore Java", "software"],
  // What follows the role matters only when the part before says nothing.
  ["Software Engineer, Data Engineer tools", "software"],
  ["Milano - Data Engineer", "data"],
  ["Beekeeper", null],
])("the role of %s", (title, role) => {
  expect(roleIn(roles, title)).toBe(role);
});

test.each([
  ["Software Engineer", "unknown"],
  ["Engineering Manager", "unknown"],
  ["Software Engineering Intern", "intern"],
  ["Stage - Sviluppatore web", "intern"],
  ["Tirocinio Data Analyst", "intern"],
  ["Engineer, early-stage products", "unknown"],
  ["Jr. Developer", "junior"],
  ["Programmatore neolaureato", "junior"],
  ["Mid-level Engineer", "mid"],
  ["SENIOR Developer", "senior"],
  ["Sr Developer", "senior"],
  ["Staff Engineer, Data Platform", "lead"],
  ["Senior Staff Engineer", "lead"],
  ["Principal Designer", "lead"],
  ["Tech Lead", "lead"],
  ["Lead Generation Developer", "unknown"],
  ["Sales Engineer, Mid-Market", "unknown"],
  ["Cloud Architect Middle East", "unknown"],
  ["Middle Office Analyst", "unknown"],
  ["Assistant to the Director", "unknown"],
  // Two levels to choose from: the job is open from the lower one.
  ["Junior/Mid Developer", "junior"],
  ["Mid-Senior Developer", "mid"],
  ["Senior or Lead Engineer", "senior"],
  ["Sviluppatore Junior o Senior", "junior"],
])("the level of %s is %s", (title, seniority) => {
  expect(seniorityIn(title)).toBe(seniority);
});
