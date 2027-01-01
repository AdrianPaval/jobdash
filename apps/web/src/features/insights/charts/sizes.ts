/*
 * Charts are drawn on the server, so that d3 never reaches the browser. The server can't measure, and one
 * drawing stretched to every width would stretch its text too: so there is one for each width, and the box
 * shows the one that fits.
 */
export const SIZES = [
  { width: 340, look: "@min-[460px]:hidden" },
  { width: 460, look: "hidden @min-[460px]:block @min-[620px]:hidden" },
  { width: 620, look: "hidden @min-[620px]:block @min-[780px]:hidden" },
  { width: 780, look: "hidden @min-[780px]:block @min-[940px]:hidden" },
  { width: 940, look: "hidden @min-[940px]:block" },
];
