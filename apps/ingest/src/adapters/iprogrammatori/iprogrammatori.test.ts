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
  network.use(msw.get(FEED, () => HttpResponse.text(body)));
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

test.each([
  ["Smart Working", "Java Developer", "remote", null],
  ["Smart Working", "Java Developer - remoto", "remote", null],
  ["Milano", "Java Developer", "unknown", "Milano"],
  ["Milano", "Java Developer - remoto", "remote", "Milano"],
  ["Milano", "Java Developer - full remote", "remote", "Milano"],
  ["Milano", "Java Developer_Ibrido/Milano", "hybrid", "Milano"],
  // It says both, so somebody has to come in.
  ["Milano", "Java Developer - ibrido o remoto", "hybrid", "Milano"],
  ["Vercelli", "Java Developer IN PRESENZA", "onsite", "Vercelli"],
  ["Milano", "Java Developer - On-site", "onsite", "Milano"],
])("in '%s', '%s' is %s", async (place, title, workMode, city) => {
  const { postings } = await read({ city: place, title });
  expect(postings).toMatchObject([
    {
      workMode,
      city,
      country: "IT",
      locationText: place,
      eligibleCountries: workMode === "remote" ? ["IT"] : null,
    },
  ]);
});

test.each(["Forlì-Cesena", "Monza e della Brianza", "Reggio Emilia", "L'Aquila", "La Spezia"])(
  "%s is a place in Italy",
  async (city) => {
    expect((await read({ city })).postings).toMatchObject([{ city, country: "IT" }]);
  },
);

test.each([
  ["Sviluppatrice Java", "software"],
  ["Analista Programmatore COBOL", "software"],
  ["SISTEMISTA INTERMEDIO", "devops"],
  ["Sistemisti di rete", "devops"],
  ["Junior Tester", "qa"],
  ["Test Analyst", "qa"],
  ["Senior Test Manager", "qa"],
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
  // They program machines, or plan what a factory makes.
  "Programmatore CNC",
  "Programmatore PLC",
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
