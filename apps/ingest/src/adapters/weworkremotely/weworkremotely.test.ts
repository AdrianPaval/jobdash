import { http as msw, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { network, testHttp } from "../../testing/network";
import { weworkremotely } from "./index";

const FEED = "https://weworkremotely.com/categories/:feed";
const ITEM = {
  title: "Fiordo: Boat Software Engineer",
  region: "Anywhere in the World",
  country: "",
  description: "&lt;p&gt;Boats &amp;amp; oars&lt;/p&gt;",
  pubDate: "Mon, 15 Jun 2026 06:31:19 +0000",
  expires_at: "Wed, 15 Jul 2026 06:31:19 +0000",
  guid: "https://weworkremotely.example/remote-jobs/7",
  link: "https://weworkremotely.example/remote-jobs/7?utm_source=rss&amp;utm_campaign=boats",
};
const rss = (items: Partial<typeof ITEM>[]) =>
  `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Boats</title>${items
    .map((item) => {
      const fields = Object.entries(item).map(([name, value]) => `<${name}>${value}</${name}>`);
      return `<item>${fields.join("\n")}</item>`;
    })
    .join("")}</channel></rss>\n`;

const answerWith = (body: string) => {
  network.use(msw.get(FEED, () => HttpResponse.text(body)));
};
/** What a feed makes of one item that differs from the usual one in these fields. */
const read = (fields: Partial<typeof ITEM>) => {
  answerWith(rss([{ ...ITEM, ...fields }]));
  return weworkremotely.fetchPage(null, testHttp());
};

test("each category we keep is a page", async () => {
  const asked: unknown[] = [];
  network.use(
    msw.get(FEED, ({ params }) => {
      asked.push(params.feed);
      return HttpResponse.text(rss([ITEM]));
    }),
  );
  let cursor: string | null = null;
  do {
    const page: { next: string | null } = await weworkremotely.fetchPage(cursor, testHttp());
    cursor = page.next;
  } while (cursor);
  expect(asked).toEqual([
    "remote-full-stack-programming-jobs.rss",
    "remote-back-end-programming-jobs.rss",
    "remote-front-end-programming-jobs.rss",
    "remote-devops-sysadmin-jobs.rss",
    "remote-design-jobs.rss",
    "remote-product-jobs.rss",
  ]);
});

test("maps every field of an item, without the feed's tracking in the link", async () => {
  const { postings } = await read({});
  expect(postings).toEqual([
    {
      sourceId: "https://weworkremotely.example/remote-jobs/7",
      title: "Boat Software Engineer",
      companyName: "Fiordo",
      category: "software",
      url: "https://weworkremotely.example/remote-jobs/7",
      applyUrl: "https://weworkremotely.example/remote-jobs/7",
      descriptionHtml: "<p>Boats &amp; oars</p>",
      hasFullDescription: true,
      workMode: "remote",
      eligibleCountries: [],
      locationText: "Anywhere in the World",
      city: null,
      country: null,
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      salaryPeriod: null,
      salaryText: null,
      postedAt: new Date("2026-06-15T06:31:19Z"),
      expiresAt: new Date("2026-07-15T06:31:19Z"),
    },
  ]);
});

test.each([
  ["Fiordo : Web Developer", "Fiordo", "Web Developer"],
  ["Fiordo: Web Developer: Boats", "Fiordo", "Web Developer: Boats"],
])("splits the title '%s'", async (title, companyName, role) => {
  const { postings } = await read({ title });
  expect(postings[0]).toMatchObject({ companyName, title: role });
});

test.each([
  ["USA Only", "", ["US"]],
  ["Europe Only", "", expect.arrayContaining(["IT", "FR"])],
  // The country says where one must be, though the region says "Anywhere".
  ["Anywhere in the World", "🇵🇱 Poland", ["PL"]],
  ["Anywhere in the World", "🇨🇦 Canada and 🇺🇸 United States of America", ["CA", "US"]],
  [
    "Anywhere in the World",
    "🇮🇹 Italy, 🇪🇸 Spain, and 🇬🇧 United Kingdom of Great Britain and Northern Ireland",
    ["IT", "ES", "GB"],
  ],
  ["Atlantis Only", "", null],
  ["Anywhere in the World", "Atlantis", null],
])("the region '%s' with the country '%s'", async (region, country, countries) => {
  const { postings } = await read({ region, country });
  expect(postings[0]?.eligibleCountries).toEqual(countries);
  expect(postings[0]?.locationText).not.toMatch(/\p{Regional_Indicator}/u);
});

test("a job that its title puts outside the allowlist is skipped", async () => {
  expect(await read({ title: "Fiordo: Sales Engineer" })).toMatchObject({ skipped: 1, invalid: 0 });
});

test("a malformed item is counted and the others are kept", async () => {
  const bad = [
    { title: "No company here" },
    { pubDate: "yesterday" },
    { expires_at: "soon" },
    { guid: "javascript:alert(1)" },
  ];
  answerWith(rss([ITEM, ...bad.map((fields) => ({ ...ITEM, ...fields }))]));
  const { postings, invalid } = await weworkremotely.fetchPage(null, testHttp());
  expect([postings.length, invalid]).toEqual([1, 4]);
});

test("an item without an expiry is kept", async () => {
  expect((await read({ expires_at: "" })).postings[0]?.expiresAt).toBeNull();
});

test.each([
  ["cut off", rss([ITEM, ITEM]).slice(0, -40)],
  ["empty", rss([])],
  ["a page of the site", "<!doctype html><html><body>Busy</body></html>"],
])("a feed that is %s fails the page", async (_, body) => {
  answerWith(body);
  await expect(weworkremotely.fetchPage(null, testHttp())).rejects.toThrow("unexpected_answer");
});

test("the recorded feeds can be read, and none of their jobs has expired", async () => {
  const now = Date.parse("2027-02-03T10:00:00Z");
  network.use(msw.get(FEED, ({ request }) => weworkremotely.recorded(new URL(request.url), now)));
  const { postings, invalid } = await weworkremotely.fetchPage(null, testHttp());
  expect(invalid).toBe(0);
  expect(postings.length).toBeGreaterThan(0);
  for (const { expiresAt } of postings) expect(expiresAt?.getTime()).toBeGreaterThan(now);
});
