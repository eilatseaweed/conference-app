import type { PDFWorker } from "pdfjs-dist";

const PAGE_WIDTH = 1600; // about 200 dots an inch on A4
const LONGEST_EDGE = 3200;
const MAX_PAGES = 40;

// The reader is large, so it loads only when there is a PDF to show. The legacy build also runs on older phones.
let reader: Promise<{ pdfjs: typeof import("pdfjs-dist"); worker: PDFWorker }> | undefined;
function loadReader() {
  reader ??= (async () => {
    const [pdfjs, { default: workerSrc }] = await Promise.all([
      import("pdfjs-dist/legacy/build/pdf.mjs") as Promise<typeof import("pdfjs-dist")>,
      import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
    ]);
    pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
    return { pdfjs, worker: new pdfjs.PDFWorker() };
  })();
  reader.catch(() => { reader = undefined; });
  return reader;
}

async function draw(url: string): Promise<{ pages: Blob[]; left: number }> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("download failed");
  const data = new Uint8Array(await response.arrayBuffer());
  const { pdfjs, worker } = await loadReader();
  const extras = new URL("pdfjs/", document.baseURI).href;
  const task = pdfjs.getDocument({
    data, worker, cMapUrl: `${extras}cmaps/`, standardFontDataUrl: `${extras}standard_fonts/`, wasmUrl: `${extras}wasm/`, iccUrl: `${extras}iccs/`,
  });
  try {
    const pdf = await task.promise;
    const count = Math.min(pdf.numPages, MAX_PAGES);
    const pages: Blob[] = [];
    for (let n = 1; n <= count; n++) {
      const page = await pdf.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(PAGE_WIDTH / size.width, LONGEST_EDGE / size.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      // "print" also draws stamps and filled form fields, and does not pause while the screen is off.
      await page.render({ canvas, viewport, intent: "print" }).promise;
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
      canvas.width = canvas.height = 0; // phones free canvas memory late otherwise
      page.cleanup();
      if (!blob) throw new Error("page too large");
      pages.push(blob);
    }
    return { pages, left: pdf.numPages - count };
  } finally {
    await task.destroy();
  }
}

let queue: Promise<unknown> = Promise.resolve();
/** Every page of a PDF as a picture. One document at a time, so that a phone does not run out of memory. */
export function pdfPages(url: string) {
  const result = queue.then(() => draw(url));
  queue = result.catch(() => {});
  return result;
}
