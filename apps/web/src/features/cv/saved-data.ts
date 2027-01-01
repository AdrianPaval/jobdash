import type { CvDamage } from "@jobdash/core";

export type SavedRow = { label: string; text: string; isDamaged: boolean };
export type SavedGroup = { title: string | null; rows: SavedRow[] };
type Path = (string | number)[];

type Names = {
  /** What a field is called. */
  label: (key: string) => string;
  skill: (id: number) => string;
  yes: string;
  no: string;
};

const isList = (value: unknown): value is object => typeof value === "object" && value !== null;

/** The stored text as data, or as it is when it isn't JSON. */
function parse(stored: string): unknown {
  try {
    return JSON.parse(stored);
  } catch {
    return stored;
  }
}

/**
 * All that is stored of a CV, as fields to read. It may have any shape, so nothing is expected of it and
 * nothing is left out, but for the IDs of entries.
 */
export function readSaved(stored: string, damage: CvDamage, names: Names): SavedGroup[] {
  const isDamaged = (path: Path) =>
    path.length > 0 && path.every((key, index) => damage.path[index] === key);
  const textOf = (value: unknown, key: string | number): string => {
    if (typeof value === "boolean") return value ? names.yes : names.no;
    if (typeof value === "number" && key === "skillIds") return names.skill(value);
    return typeof value === "string" || typeof value === "number" ? String(value) : "";
  };
  const rowsOf = (value: unknown, path: Path, label: string): SavedRow[] => {
    const key = path.at(-1) ?? "";
    if (Array.isArray(value)) {
      if (!value.some(isList)) {
        const text = value.map((one) => textOf(one, key)).filter(Boolean);
        return [{ label, text: text.join("\n"), isDamaged: isDamaged(path) }];
      }
      return value.flatMap((one, index) => rowsOf(one, [...path, index], `${label} ${index + 1}`));
    }
    if (isList(value))
      return Object.entries(value)
        .filter(([inner]) => inner !== "id")
        .flatMap(([inner, one]) =>
          rowsOf(
            one,
            [...path, inner],
            // A link says which one it is: "Links 1 · Label".
            typeof key === "number" && path.length > 2
              ? `${label} · ${names.label(inner)}`
              : names.label(inner),
          ),
        );
    return [{ label, text: textOf(value, key), isDamaged: isDamaged(path) }];
  };

  const data = parse(stored);
  if (!isList(data) || Array.isArray(data))
    return [{ title: null, rows: [{ label: "", text: stored, isDamaged: false }] }];
  return Object.entries(data)
    .flatMap(([key, value]): SavedGroup[] => {
      const title = names.label(key);
      if (Array.isArray(value))
        return value.map((one, index) => ({
          title: `${title} ${index + 1}`,
          rows: rowsOf(one, [key, index], title),
        }));
      return [{ title: isList(value) ? title : null, rows: rowsOf(value, [key], title) }];
    })
    .filter(({ rows }) => rows.length > 0);
}

/** The same as plain text, without the fields that are empty. */
export const toPlainText = (groups: SavedGroup[]) =>
  groups
    .map(({ title, rows }) => {
      const filled = rows.filter(({ text }) => text !== "");
      const lines = filled.map(({ label, text }) => (label ? `${label}: ${text}` : text));
      return lines.length > 0 ? [...(title ? [title] : []), ...lines].join("\n") : "";
    })
    .filter(Boolean)
    .join("\n\n");
