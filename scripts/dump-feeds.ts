/**
 * Saves one dump of RemoteOK and of Himalayas' newest pages to feed-dumps/<date>/, which git ignores:
 * it's real posting text. Run it on day 1, 2 and 8. Ticket 1.4 compares the dumps.
 */
import { mkdir, writeFile } from "node:fs/promises";

const HIMALAYAS_PAGES = 10; // 20 jobs each, the most the API allows
const folder = `feed-dumps/${new Date().toISOString().slice(0, 10)}`;

async function dump(url: string, file: string): Promise<unknown> {
  const response = await fetch(url, { headers: { "User-Agent": "jobdash-feed-check/1.0" } });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const body = await response.text();
  await writeFile(`${folder}/${file}`, body);
  return JSON.parse(body);
}

await mkdir(folder, { recursive: true });
await dump("https://remoteok.com/api", "remoteok.json");

let cursor: string | undefined;
for (let page = 1; page <= HIMALAYAS_PAGES; page++) {
  const query = new URLSearchParams({ limit: "20", ...(cursor && { cursor }) });
  const file = `himalayas-${String(page).padStart(2, "0")}.json`;
  const body = (await dump(`https://himalayas.app/jobs/api?${query}`, file)) as {
    nextCursor?: string;
  };
  cursor = body.nextCursor;
  if (!cursor) break;
  await new Promise((done) => setTimeout(done, 1_000));
}
console.log(`Saved to ${folder}`);
