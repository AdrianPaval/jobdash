import { expect, test } from "vitest";
import { createDictionary, findMentions, matchKey } from "./match";

test.each([
  ["Node.js", "nodejs"],
  ["NodeJS", "nodejs"],
  ["node js", "nodejs"],
  ["Qualità del software", "qualitadelsoftware"],
  ["CI/CD", "cicd"],
  // Without their signs, these would all be "c", and .NET would be the English word "net".
  ["C", "c"],
  ["C#", "c#"],
  ["C++", "c++"],
  [".NET", ".net"],
  ["ASP.NET", "aspnet"],
])("%s is matched as %s", (text, key) => {
  expect(matchKey(text)).toBe(key);
});

const dictionary = createDictionary(
  Object.entries({
    node: ["Node.js"],
    react: ["React", "React.js"],
    "react-native": ["React Native"],
    csharp: ["C#"],
    cpp: ["C++"],
    dotnet: [".NET"],
    java: ["Java"],
    javascript: ["JavaScript", "JS"],
    asana: ["Asana"],
    cicd: ["CI/CD"],
    testing: ["Software testing", "Collaudo del software"],
    kubernetes: ["Kubernetes", "K8s"],
    go: ["Golang", "Go!"],
    r: ["R!"],
    bi: ["BI"],
    spring: ["Spring!", "Java Spring"],
    "java-of-spring": ["Java Spring"],
  }).flatMap(([id, names]) =>
    names.map((name) => ({ id, alias: name.replace("!", ""), isAmbiguous: name.endsWith("!") })),
  ),
);
const found = (text: string) => findMentions(dictionary, text).map(({ id }) => id);

test.each([
  ["Node.js, NodeJS and node js", ["node"]],
  ["React/Node.js", ["react", "node"]],
  // The longest name wins, and its words aren't read again.
  ["React Native", ["react-native"]],
  ["React Native, and React too", ["react-native", "react"]],
  ["C#/.NET and C++17", ["csharp", "dotnet", "cpp"]],
  ["JavaScript isn't Java", ["javascript", "java"]],
  ["our CI/CD (or CI CD)", ["cicd"]],
  ["CI / CD", ["cicd"]],
  ["strumenti di BI", ["bi"]],
  // One name can say two skills.
  ["Java Spring", ["spring", "java-of-spring"]],
  ["esperienza nel collaudo del software", ["testing"]],
  ["conoscenza dell’architettura e di Kubernetes.", ["kubernetes"]],
  ["K8S", ["kubernetes"]],
])("finds the skills of: %s", (text, ids) => {
  expect(found(text)).toEqual(ids);
});

test.each([
  ["Go and R", "ambiguous words are skipped"],
  ["You go further with R&D", "and so are the everyday ones"],
  ["net salary, reaction, javanese", "a part of a word isn't a skill"],
  ["Work as an A player", "words are joined only where a name has a break"],
  ["we test our software. Testing matters", "a name doesn't cross a sentence"],
  ["software\ntesting", "nor a line"],
  ["software, testing", "nor a comma"],
  ["bi-weekly and Bi-annual meetings", "two letters are a skill only in capitals"],
])("finds nothing in: %s (%s)", (text) => {
  expect(found(text)).toEqual([]);
});

test("an unambiguous name of an ambiguous skill counts", () => {
  expect(found("Golang")).toEqual(["go"]);
});

test("a mention keeps the posting's own words", () => {
  expect(findMentions(dictionary, "We like NodeJS and node js.")).toEqual([
    { id: "node", mention: "NodeJS" },
  ]);
});
