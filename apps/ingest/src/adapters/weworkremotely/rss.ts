import { Parser } from "htmlparser2";

/** The items of an RSS feed, each with the text of its fields. Null when the feed isn't complete. */
export function rssItems(xml: string) {
  if (!/<\/rss>\s*$/.test(xml)) return null;
  const items: Record<string, string>[] = [];
  let item: Record<string, string> | null = null;
  let field: string | null = null;
  const parser = new Parser(
    {
      onopentag(name) {
        if (name === "item") items.push((item = {}));
        else if (item && !field) item[(field = name)] = "";
      },
      ontext(text) {
        if (item && field) item[field] += text;
      },
      onclosetag(name) {
        if (name === "item") item = null;
        if (name === field) field = null;
      },
    },
    { xmlMode: true },
  );
  parser.end(xml);
  return items.map((fields) =>
    Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, value.trim()])),
  );
}
