import { expect, test } from "vitest";
import { pdfFileName } from "./file-name";

test.each([
  ["Alex Rossi", "Alex-Rossi-CV-IT.pdf"],
  ["  Nicolò  D’Àngelo ", "Nicolo-D-Angelo-CV-IT.pdf"],
  ["Łukasz Bjørn Weiß", "Lukasz-Bjorn-Weiss-CV-IT.pdf"],
  ["J. R. (Jo) Doe-Smith", "J-R-Jo-Doe-Smith-CV-IT.pdf"],
])("the file of %s is %s", (fullName, file) => {
  expect(pdfFileName(fullName, "Frontend", "it")).toBe(file);
});

test("without a name in Latin letters the CV's own goes in, and without that one nothing", () => {
  expect(pdfFileName("", "Frontend – città", "en")).toBe("Frontend-citta-CV-EN.pdf");
  expect(pdfFileName("Алекс", "Frontend", "en")).toBe("Frontend-CV-EN.pdf");
  expect(pdfFileName("Алекс", "履歴書", "en")).toBe("CV-EN.pdf");
});
