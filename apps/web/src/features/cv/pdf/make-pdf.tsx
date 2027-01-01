import { Font, pdf } from "@react-pdf/renderer";
import type { ComponentProps } from "react";
import { CvDocument } from "./cv-document";
import { cutWord } from "./hyphenate";

let fonts: Promise<unknown> | undefined;
/** Once per visit. After a failure, such as a lost connection, the next call tries again. */
const loadFonts = () =>
  (fonts ??= load().catch((error: unknown) => {
    fonts = undefined;
    Font.clear();
    throw error;
  }));

async function load() {
  const faces = [
    ["Sans", 400, new URL("./fonts/source-sans-3-400.woff", import.meta.url)],
    ["Sans", 700, new URL("./fonts/source-sans-3-700.woff", import.meta.url)],
    ["Serif", 700, new URL("./fonts/source-serif-4-700.woff", import.meta.url)],
  ] as const;
  for (const [family, fontWeight, { href }] of faces)
    Font.register({ family, src: href, fontWeight });
  await Promise.all(faces.map(([fontFamily, fontWeight]) => Font.load({ fontFamily, fontWeight })));
}

/** The CV as a PDF, made here in the browser. Nothing of it is sent or kept. */
export async function makePdf(props: ComponentProps<typeof CvDocument>): Promise<Blob> {
  await loadFonts();
  Font.registerHyphenationCallback((word) => cutWord(word, props.language));
  return pdf(<CvDocument {...props} />).toBlob();
}
