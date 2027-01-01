import { expect, test } from "vitest";
import { readSalary } from "./parse";

const eur = (min: number | null, max: number | null, period = "year") => ({
  ...{ min, max, period },
  currency: "EUR",
});

// Every text here is made up: none is a real company's.
test.each([
  ["RAL 35.000–45.000 €", eur(35_000, 45_000)],
  ["€40k-50k", eur(40_000, 50_000)],
  ["Offriamo una RAL tra 30.000 e 38.000 euro, in base all’esperienza.", eur(30_000, 38_000)],
  ["RAL: 35/45K", eur(35_000, 45_000)],
  ["RAL 30/35.000 €", eur(30_000, 35_000)],
  ["Tariffa giornaliera 250 €", eur(250, null, "day")],
  ["40.000€ - 50.000€ RAL + bonus", eur(40_000, 50_000)],
  ["€ 35.000,00 - € 42.000,00 annual gross (RAL)", eur(35_000, 42_000)],
  ["Retribuzione annua lorda da € 32.000,00 a € 41.500,00", eur(32_000, 41_500)],
  ["RAL a partire da 28mila euro", eur(28_000, null)],
  ["RAL fino a 50k", eur(null, 50_000)],
  ["Stipendio: 1.800 € lordi al mese", eur(1_800, null, "month")],
  ["Retribuzione mensile lorda 1.900-2.300 € per 14 mensilità", eur(1_900, 2_300, "month")],
  ["RAL 31.000 € su 14 mensilità", eur(31_000, null)],
  ["The gross annual salary is from 42,000 EUR.", eur(42_000, null)],
  ["Salary: 38 000 – 46 000 € gross per year + bonus", eur(38_000, 46_000)],
  ["Annual base salary of €55,000-€65,000, plus a 10% bonus", eur(55_000, 65_000)],
  ["Compenso 200-250 € al giorno", eur(200, 250, "day")],
  ["Salary range\n€ 48.000 - € 60.000", eur(48_000, 60_000)],
  ["Contratto a tempo indeterminato, 35k-42k €", eur(35_000, 42_000)],
])("reads %j", (text, salary) => {
  expect(readSalary(text)).toMatchObject(salary);
});

test.each([
  ["The base pay is $120,000 - $150,000 USD a year.", 120_000, 150_000, "USD", "year"],
  ["Pay: $55 to $70 per hour", 55, 70, "USD", "hour"],
  ["Salary: $95,000 – $110,000 CAD", 95_000, 110_000, "CAD", "year"],
  ["The salary is between £45k and £52k.", 45_000, 52_000, "GBP", "year"],
  ["Gross monthly pay of 14,000 to 18,000 PLN", 14_000, 18_000, "PLN", "month"],
])("reads %j in its own currency", (text, min, max, currency, period) => {
  expect(readSalary(text)).toMatchObject({ min, max, currency, period });
});

test.each([
  "We raised €20 million in our Series B round.",
  "We have raised $300,000 in seed funding, and we pay well.",
  "Abbiamo raccolto 350.000 € di finanziamenti.",
  "A signing bonus of $10,000",
  "Annual bonus: up to €12,000",
  "€10.000 di premio annuo",
  "You get a €12,000 learning budget per year.",
  "Salary on request, and a €12,000 yearly training allowance",
  "Gestirai clienti con un fatturato di 100.000-300.000 €",
  "Our product saves teams $50,000 per year.",
  "Stipendio netto di 1.800 € al mese",
  "1.700 € netti al mese, stipendio fisso",
  "On-target earnings: $180,000 – $220,000",
  "€50k-€100k deals",
  "Relocation package: $10,000 - $15,000",
  "Our salary platform processes €50,000 - €60,000 per minute",
  "We pay out $100,000 per year in prizes",
  "Ticket restaurant da 8 € al giorno, 14 mensilità",
  "RAL commisurata all’esperienza. Siamo 12.000 persone.",
  "Salary: 35-45",
  "Salary: €500 per week",
  "Salary: €5 per year",
  "Salary: €900,000 per year",
  "A competitive salary, 25 days of holiday and a €50 voucher",
  "We have 40,000 customers in 30 countries.",
  "Siamo in 1.200 in 14 Paesi, dal 2009.",
  "Meal vouchers of €8 a day",
  "",
])("finds no salary in %j", (text) => {
  expect(readSalary(text)).toBeNull();
});

test("says how many months' pay a year has, when the text does", () => {
  expect(readSalary("2.000 € lordi al mese per 14 mensilità")?.payments).toBe(14);
  expect(readSalary("2.000 € lordi al mese")?.payments).toBeUndefined();
});

test("goes on after an amount that isn't pay", () => {
  const text = "We raised €5M.\nEvery year you get a €1,500 budget.\nSalary: €40,000-€48,000";
  expect(readSalary(text)).toMatchObject(eur(40_000, 48_000));
});

test("reads a long text with many numbers quickly", () => {
  const text = "1 000 1.000 € 10-20 ".repeat(2_000);
  const start = performance.now();
  readSalary(text);
  expect(performance.now() - start).toBeLessThan(1_000);
});
