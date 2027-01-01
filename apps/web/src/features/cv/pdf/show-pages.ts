// The build for older browsers too: a phone may be a few years behind.
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";

/** Sharp on a phone's screen, without the memory that its full resolution would take. */
const MAX_WIDTH = 1400;

type Options = {
  /** Said about a page, whose text a canvas can't say. */
  labelOf: (page: number, count: number) => string;
  signal: AbortSignal;
  onFirstPage: (count: number) => void;
};

/** pdf.js reads the file in a worker, which comes from our own site like the rest. */
export function startPdfWorker() {
  GlobalWorkerOptions.workerPort ??= new Worker(new URL("./pdf-worker.ts", import.meta.url), {
    type: "module",
  });
}

/** Draws the pages of a PDF in a box, as the file has them. */
export async function showPages(file: Blob, box: HTMLElement, options: Options) {
  const { labelOf, signal, onFirstPage } = options;
  startPdfWorker();
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pages = await task.promise;
    const wanted = Math.min(MAX_WIDTH, box.clientWidth * window.devicePixelRatio);
    for (let number = 1; number <= pages.numPages && !signal.aborted; number += 1) {
      const page = await pages.getPage(number);
      const viewport = page.getViewport({
        scale: wanted / page.getViewport({ scale: 1 }).width,
      });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      canvas.className = "mb-3.5 block w-full border border-line bg-white";
      canvas.role = "img";
      canvas.ariaLabel = labelOf(number, pages.numPages);
      await page.render({ canvas, viewport }).promise;
      if (signal.aborted) return;
      if (number === 1) {
        box.replaceChildren();
        onFirstPage(pages.numPages);
      }
      box.appendChild(canvas);
    }
  } finally {
    await task.destroy();
  }
}
