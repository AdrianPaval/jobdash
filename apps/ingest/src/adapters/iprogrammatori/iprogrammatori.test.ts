import { http as msw, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { network, testHttp } from "../../testing/network";
import { iprogrammatori } from "./index";

const FEED = "https://www.iprogrammatori.it/rss/offerte-lavoro-crawler.xml";
const JOB = {
  id: "930001",
  title: "Sviluppatore Barche & Remi",
  url: "https://iprogrammatori.example/lavoro/930001.aspx",
  content: "Fiordo costruisce barche &amp; remi.\r\n\r\nCompetenze richieste: <nodi> marinari",
  city: "Milano",
  company: "Fiordo",
  requirements: "<nodi> marinari",
  date: "05/06/2026",
  jobtype: "Full time",
};
const feed = (jobs: Partial<typeof JOB>[]) =>
  `<?xml version="1.0" encoding="utf-8"?>\n<!-- A notice --><iprogrammatori>${jobs
    .map((job) => {
      const fields = Object.entries(job).map(([key, value]) =>
        key === "jobtype" ? `<${key}>${value}</${key}>` : `<${key}><![CDATA[${value}]]></${key}>`,
      );
      return `<job>\r\n${fields.join("\r\n")}\r\n</job>`;
    })
    .join("\r\n")}\r\n</iprogrammatori>\r\n`;

const answerWith = (body: string) => {
  network.use(
    msw.get(FEED, ({ request }) =>
      // As the site does: its feed isn't sent as RSS.
      request.headers.get("Accept")?.includes("text/xml")
        ? HttpResponse.text(body, { headers: { "Content-Type": "text/xml" } })
        : new HttpResponse(null, { status: 406 }),
    ),
  );
};
/** What the feed makes of one job that differs from the usual one in these fields. */
const read = (fields: Partial<typeof JOB>) => {
  answerWith(feed([{ ...JOB, ...fields }]));
  return iprogrammatori.fetchPage(null, testHttp());
};

test("maps every field of a job", async () => {
  const { postings, next } = await read({});
  expect(next).toBeNull();
  expect(postings).toEqual([
    {
      sourceId: "930001",
      title: "Sviluppatore Barche & Remi",
      companyName: "Fiordo",
      category: "software",
      url: "https://iprogrammatori.example/lavoro/930001.aspx",
      applyUrl: "https://iprogrammatori.example/lavoro/930001.aspx",
      descriptionHtml:
        "<p>Fiordo costruisce barche &amp; remi.</p><p>Competenze richieste: &lt;nodi&gt; marinari</p>",
      hasFullDescription: true,
      workMode: "unknown",
      eligibleCountries: null,
      locationText: "Milano",
      city: "Milano",
      country: "IT",
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      salaryPeriod: null,
      salaryText: null,
      postedAt: new Date("2026-06-05T00:00:00Z"),
      expiresAt: null,
    },
  ]);
});

test.each<[string, string, string, string | null, string[] | null]>([
  ["Smart Working", "Java Developer", "remote", null, ["IT"]],
  ["Smart Working", "Java Developer - remoto", "remote", null, ["IT"]],
  ["Milano", "Java Developer", "unknown", "Milano", null],
  ["Milano", "Java Developer - remoto", "remote", "Milano", ["IT"]],
  ["Milano", "Java Developer - full remote", "remote", "Milano", ["IT"]],
  ["Milano", "Java Developer_Ibrido/Milano", "hybrid", "Milano", null],
  // It says both, so somebody has to come in.
  ["Milano", "Java Developer - ibrido o remoto", "hybrid", "Milano", null],
  ["Vercelli", "Java Developer IN PRESENZA", "onsite", "Vercelli", null],
  ["Milano", "Java Developer (no remoto)", "unknown", "Milano", null],
  ["Milano", "Java Developer - 2 giorni in remoto", "hybrid", "Milano", null],
  ["Milano", "Remote Debugging Developer", "unknown", "Milano", null],
  ["Milano", "Java Developer - REMOTE", "remote", "Milano", ["IT"]],
  // These say what is built, not from where.
  ["Smart Working", "Hybrid Cloud Engineer", "remote", null, ["IT"]],
  ["Smart Working", "Sviluppatore Cloud Ibrido", "remote", null, ["IT"]],
  ["Smart Working", "Sviluppatore app ibride", "remote", null, ["IT"]],
  ["Smart Working", "Java Developer, non in presenza", "remote", null, ["IT"]],
  ["Milano", "Java Developer - On-site", "onsite", "Milano", null],
])("in '%s', '%s' is %s", async (place, title, workMode, city, eligibleCountries) => {
  const { postings } = await read({ city: place, title });
  expect(postings).toMatchObject([
    {
      workMode,
      city,
      country: "IT",
      locationText: place,
      eligibleCountries,
    },
  ]);
});

test.each([
  "Forlì-Cesena",
  "Monza e della Brianza",
  "Reggio Emilia",
  "L'Aquila",
  "La Spezia",
  "Valle d'Aosta",
  "Olbia-Tempio",
])("%s is a place in Italy", async (city) => {
  expect((await read({ city })).postings).toMatchObject([{ city, country: "IT" }]);
});

test.each([
  ["Sviluppatrice Java", "software"],
  ["Analista Programmatore COBOL", "software"],
  ["SISTEMISTA INTERMEDIO", "devops"],
  ["Sistemisti di rete", "devops"],
  ["Junior Tester", "qa"],
  ["Test Analyst", "qa"],
  ["Senior Test Manager", "qa"],
  ["Automation Tester", "qa"],
  // What else the title says comes first.
  ["Software Developer / Tester", "software"],
  ["Data Engineer / Tester", "data"],
  ["Pen Tester", "security"],
  ["Application Security Tester", "security"],
  ["Data Engineer", "data"],
  ["Help Desk Tecnico", "it_support"],
])("'%s' is %s", async (title, category) => {
  expect((await read({ title })).postings).toMatchObject([{ category }]);
});

test.each([
  "Analista Funzionale",
  "Business Analyst",
  "Project Manager ICT",
  "Consulente SAP MM",
  // Work on machines, in a factory or in sales.
  "Programmatore CNC",
  "Programmatore PLC",
  "Programmatore Siemens PLC",
  "Programmatore e operatore CNC",
  "Programmatore (CNC)",
  "Programmatore - PLC",
  "Sviluppatore commerciale",
  "Project Manager Cyber Security",
  "PMO Cyber Security",
  "Electrical Tester",
  "Battery Tester",
  "Clinical Test Manager",
  "Programmatore di produzione",
])("'%s' isn't a kind of job we keep", async (title) => {
  expect(await read({ title })).toMatchObject({ postings: [], skipped: 1, invalid: 0 });
});

test.each<[string, Partial<typeof JOB>]>([
  ["a place that isn't in Italy", { city: "Romania" }],
  ["no place", { city: "" }],
  ["a date that isn't one", { date: "31/02/2026" }],
  ["a date in another order", { date: "2026-06-05" }],
  ["a link that isn't one", { url: "javascript:alert(1)" }],
  ["no company", { company: "" }],
  ["no title", { title: "" }],
])("a job with %s is counted as unreadable, and the others are kept", async (_name, fields) => {
  answerWith(feed([JOB, { ...JOB, ...fields }]));
  const { postings, invalid } = await iprogrammatori.fetchPage(null, testHttp());
  expect([postings.length, invalid]).toEqual([1, 1]);
});

test.each([
  ["cut off", feed([JOB, JOB]).slice(0, -40)],
  ["empty", feed([])],
  ["a page of the site", "<!doctype html><html><body>Not found</body></html>"],
])("a feed that is %s fails the page", async (_name, body) => {
  answerWith(body);
  await expect(iprogrammatori.fetchPage(null, testHttp())).rejects.toThrow("unexpected_answer");
});

test("the recorded feed can be read, and its newest job is from today", async () => {
  const now = Date.parse("2027-02-03T10:00:00Z");
  network.use(msw.get(FEED, ({ request }) => iprogrammatori.recorded(new URL(request.url), now)));
  const { postings, invalid } = await iprogrammatori.fetchPage(null, testHttp());
  expect(invalid).toBe(0);
  expect(new Set(postings.map(({ workMode }) => workMode))).toEqual(new Set(["remote", "unknown"]));
  const newest = Math.max(...postings.map(({ postedAt }) => postedAt?.getTime() ?? 0));
  expect(now - newest).toBeLessThan(3 * 24 * 60 * 60 * 1000);
});
