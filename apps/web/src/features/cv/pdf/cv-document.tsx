import { Document, Link, Page, Text, View } from "@react-pdf/renderer";
import { Fragment, type ComponentProps, type ReactNode } from "react";
import type { PrintWords, Template } from "../components/paper-page";
import { shortUrl } from "../entries";
import type { PrintedCv, PrintedEntry } from "../print-cv";
import { cutWord } from "./hyphenate";

type Style = Exclude<ComponentProps<typeof View>["style"], undefined | readonly unknown[]>;
type TextStyle = Exclude<ComponentProps<typeof Text>["style"], undefined | readonly unknown[]>;
type Props = { cv: PrintedCv; template: Template; language: "en" | "it"; words: PrintWords };

/** The editor's page is 780px wide, and an A4 page 595.28 points. */
const px = (pixels: number) => (pixels * 595.28) / 780;
const INK = "#141a26";
const MUTE = "#566177";
const RULING = "#d9dfe8";

const LOOKS = {
  letter: {
    text: { fontSize: px(14), lineHeight: 1.45 },
    small: { fontSize: px(13), lineHeight: 1.45 },
    name: { fontFamily: "Serif", fontSize: px(32), lineHeight: 1.15 },
    headline: { fontSize: px(16), lineHeight: 1.45 },
    heading: {
      ...{ fontFamily: "Serif", fontSize: px(17), lineHeight: 1.2 },
      ...{ marginBottom: px(6), paddingBottom: px(4) },
      ...{ borderBottomWidth: px(1), borderColor: RULING },
    },
    gap: px(20),
  },
  compact: {
    text: { fontSize: px(13), lineHeight: 1.38 },
    small: { fontSize: px(12), lineHeight: 1.38 },
    name: { fontFamily: "Sans", fontSize: px(26), lineHeight: 1.15 },
    headline: { fontSize: px(14.5), lineHeight: 1.38 },
    heading: {
      ...{ fontFamily: "Sans", fontSize: px(11.5), lineHeight: 1.38 },
      ...{ letterSpacing: px(0.7), textTransform: "uppercase", alignSelf: "flex-start" },
      ...{ marginBottom: px(4), borderBottomWidth: px(1.5), borderColor: INK },
    },
    gap: px(12),
  },
} as const satisfies Record<Template, Record<string, TextStyle | number>>;
const ENTRY_GAP = px(10);
const BOLD = { fontWeight: 700 } as const;
const ROW = { flexDirection: "row" } as const;
/** A joined "fi" is one sign, which some programs read as an "f": "Profilo" would be "Proflo". */
const SEPARATE_LETTERS = { fontFeatureSettings: { liga: false } } as const;
const PLAIN_LINK = { color: INK, textDecoration: "none" } as const;

/** A title goes on with the next word, not with half of one. */
const keepWord = (word: string) => cutWord(word, "en");

/**
 * The CV as it prints. The editor's page is a close copy of it: a change to a size or to the order
 * goes in both. Each template prints every field (ADR 0026).
 */
export function CvDocument({ cv, template, language, words }: Props) {
  const look = LOOKS[template];
  /** Room for a heading and four lines, the least that a paragraph takes when it breaks. */
  const ahead = look.text.fontSize * look.text.lineHeight * 4;

  const heading = (title: string) => <Text style={{ ...BOLD, ...look.heading }}>{title}</Text>;
  const part = (title: string, children: ReactNode) => (
    <>
      <View wrap={false} minPresenceAhead={ahead} style={{ marginTop: look.gap }}>
        {heading(title)}
      </View>
      {children}
    </>
  );
  /** The first entry's title stays with the heading, and every title with the lines under it. */
  const entry = (one: PrintedEntry, title: string | null) => {
    const hasMore = one.text !== "" || one.highlights.length > 0 || one.tech !== "";
    return (
      // No box around it: a title only moves to the next page with something above it in its own.
      <Fragment key={one.id}>
        <View
          wrap={false}
          minPresenceAhead={hasMore ? ahead : 0}
          style={{ marginTop: title === null ? ENTRY_GAP : look.gap }}
        >
          {title !== null && heading(title)}
          <View style={ROW}>
            <Text style={{ flex: 1 }} hyphenationCallback={keepWord}>
              <Text style={BOLD}>{one.title}</Text>
              {one.title && one.subtitle && " · "}
              {one.subtitle}
            </Text>
            {one.dates && <Text style={{ marginLeft: px(12) }}>{one.dates}</Text>}
          </View>
          {one.location && <Text style={{ ...look.small, color: MUTE }}>{one.location}</Text>}
          {one.url && (
            <Text style={{ ...look.small, color: MUTE }}>
              <Link src={one.url} style={{ ...PLAIN_LINK, color: MUTE }}>
                {shortUrl(one.url)}
              </Link>
            </Text>
          )}
        </View>
        {one.text && <Text>{one.text}</Text>}
        {one.highlights.map((text, index) => (
          <View key={index} wrap={false} style={ROW}>
            <Text style={{ width: px(16), paddingLeft: px(4) }}>•</Text>
            <Text style={{ flex: 1 }}>{text}</Text>
          </View>
        ))}
        {one.tech && (
          <Text style={{ ...look.small, color: MUTE }}>
            {words.tech}: {one.tech}
          </Text>
        )}
      </Fragment>
    );
  };
  const list = (section: PrintedCv["sections"][number]["section"]) => {
    const found = cv.sections.find((one) => one.section === section);
    return found?.entries.map((one, index) => entry(one, index === 0 ? found.title : null));
  };

  const links = cv.links.map(({ id, url, name }) => (
    <Link key={id} src={url} style={PLAIN_LINK}>
      {name}
    </Link>
  ));
  const contacts = [
    ...cv.contacts.map((contact) =>
      contact === cv.email ? (
        <Link key={contact} src={`mailto:${contact}`} style={PLAIN_LINK}>
          {contact}
        </Link>
      ) : (
        contact
      ),
    ),
    ...links,
  ];
  const nameStyle = { ...BOLD, ...look.name };
  const headlineStyle = { ...look.headline, marginTop: px(2) };
  const summary = cv.summary && part(words.summary, <Text>{cv.summary}</Text>);
  const languages = cv.languages && part(words.languages, <Text>{cv.languages}</Text>);

  return (
    <Document
      title={[cv.fullName, "CV"].filter(Boolean).join(" – ")}
      author={cv.fullName}
      language={language}
    >
      <Page
        size="A4"
        style={{
          ...look.text,
          ...{ ...SEPARATE_LETTERS, fontFamily: "Sans", fontWeight: 400, color: INK },
          ...{ paddingVertical: px(52), paddingHorizontal: px(56) },
        }}
      >
        {template === "compact" ? (
          <>
            <View style={{ ...ROW, ...rule(2, INK), paddingBottom: px(8) }}>
              <View style={{ flex: 1, paddingRight: px(20) }}>
                {cv.fullName && <Text style={nameStyle}>{cv.fullName}</Text>}
                {cv.headline && <Text style={headlineStyle}>{cv.headline}</Text>}
              </View>
              <View style={{ flex: 1 }}>
                {contacts.map((contact, index) => (
                  <Text key={index} style={{ ...look.small, textAlign: "right" }}>
                    {contact}
                  </Text>
                ))}
              </View>
            </View>
            {cv.groups.length > 0 &&
              part(
                words.skills,
                cv.groups.map((group) => (
                  <Text key={group.title}>
                    <Text style={BOLD}>{group.title}:</Text> {group.skills}
                  </Text>
                )),
              )}
            {languages}
            {summary}
            {list("experience")}
            {list("projects")}
            <View style={{ ...ROW, gap: px(24) }}>
              {(["education", "certifications"] as const).map((section) => {
                const entries = list(section);
                return (
                  entries && (
                    <View key={section} style={{ flex: 1 }}>
                      <View />
                      {entries}
                    </View>
                  )
                );
              })}
            </View>
          </>
        ) : (
          <>
            <View style={{ ...rule(1, INK), paddingBottom: px(12) }}>
              {cv.fullName && <Text style={nameStyle}>{cv.fullName}</Text>}
              {cv.headline && <Text style={headlineStyle}>{cv.headline}</Text>}
              {contacts.length > 0 && (
                <Text style={{ marginTop: px(4) }}>
                  {contacts.flatMap((contact, index) => (index > 0 ? [" · ", contact] : [contact]))}
                </Text>
              )}
            </View>
            {summary}
            {list("experience")}
            {list("projects")}
            {list("education")}
            {list("certifications")}
            {cv.skills && part(words.skills, <Text>{cv.skills}</Text>)}
            {languages}
          </>
        )}
        {cv.privacy && (
          <Text
            style={{ fontSize: px(11), lineHeight: 1.45, color: MUTE, marginTop: px(24) }}
            wrap={false}
          >
            {cv.privacy}
          </Text>
        )}
      </Page>
    </Document>
  );
}

const rule = (width: number, borderColor: string): Style => ({
  borderBottomWidth: px(width),
  borderColor,
});
