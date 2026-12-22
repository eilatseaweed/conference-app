import { paginate, pdfOfImages, type Block, type PageImage } from "./pdfFile";

// A4 at 96 dots an inch, with the margins of the print style.
const PAGE = { width: 794, height: 1123, side: 53, top: 45 };
const WIDTH = PAGE.width - 2 * PAGE.side;
const HEIGHT = PAGE.height - 2 * PAGE.top;
const SHARPNESS = 2;
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const BLOCKS = "tr, p, h1, h2, h3, li, img, header, figcaption, .sign-row, .approvals";

const asDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});
async function load(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("download failed");
  return response.blob();
}

/** The app's own styles as they apply in print, with the fonts inside, since a drawing cannot load files. */
async function printStyles(): Promise<string> {
  const css: string[] = [];
  const fonts: Promise<string>[] = [];
  const collect = (rules: CSSRuleList, base: string) => {
    for (const rule of rules) {
      if (rule instanceof CSSFontFaceRule) {
        const file = /url\(["']?([^"')]+)["']?\)/.exec(rule.cssText);
        if (file) fonts.push(load(new URL(file[1]!, base).href).then(asDataUrl).then((data) => rule.cssText.replace(/src:[^;]+;/, `src: url("${data}") format("woff2");`)));
      } else if (rule instanceof CSSMediaRule) {
        if (rule.conditionText === "print") collect(rule.cssRules, base);
        else if (!rule.conditionText.includes("prefers-color-scheme")) css.push(rule.cssText);
      } else if (rule instanceof CSSStyleRule) css.push(rule.cssText);
    }
  };
  for (const sheet of document.styleSheets) collect(sheet.cssRules, sheet.href ?? document.baseURI);
  return [...await Promise.all(fonts), ...css].join("\n");
}

async function picture(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/**
 * Makes a PDF of a document on the screen, laid out as in print. The browser's own print window cannot
 * give the file back to the app, so the pages are drawn here, as pictures.
 */
export async function documentPdf(source: HTMLElement): Promise<Blob> {
  const styles = await printStyles();
  const frame = document.createElement("iframe");
  frame.style.cssText = `position: fixed; top: 0; left: 0; width: ${WIDTH}px; height: 100px; border: 0; opacity: 0; pointer-events: none;`;
  frame.setAttribute("aria-hidden", "true");
  document.body.append(frame);
  const urls: string[] = [];
  try {
    const page = frame.contentDocument!;
    page.documentElement.dir = "rtl";
    page.documentElement.style.overflow = "hidden";
    const style = page.createElement("style");
    style.textContent = styles;
    page.head.append(style);
    const copy = page.importNode(source, true);
    copy.querySelectorAll(".no-print").forEach((element) => element.remove());

    // Pictures are fetched first: drawing one straight from storage would lock the canvas.
    const images = [...copy.querySelectorAll("img")];
    const pictures: HTMLImageElement[] = [];
    for (const image of images) {
      const url = URL.createObjectURL(await load(image.src));
      urls.push(url);
      pictures.push(await picture(url));
      image.src = url;
    }
    page.body.append(copy);
    await Promise.all([...page.fonts].map((font) => font.load()));
    await Promise.all(images.map((image) => image.decode()));

    const places = images.map((image) => image.getBoundingClientRect());
    const total = Math.ceil(copy.getBoundingClientRect().bottom);
    const elements = [...copy.querySelectorAll<HTMLElement>(BLOCKS)].filter((element) => !element.parentElement!.closest(BLOCKS));
    const blocks = elements
      .map((element): Block => {
        const { top, bottom } = element.getBoundingClientRect();
        const attachment = element.closest(".attachment");
        return { top, bottom, starts: !!attachment && attachment.querySelector(BLOCKS) === element, leads: element.matches("h2, h3, figcaption:not(:last-child)") };
      })
      .filter((block) => block.bottom > block.top);

    // The text is drawn with same-sized blanks in place of the pictures, and the pictures on top.
    // Heights are fixed as measured, because a drawing rounds lines differently and a long report would drift.
    const heights = elements.map((element) => element.getBoundingClientRect().height);
    elements.forEach((element, i) => { element.style.height = `${heights[i]}px`; });
    images.forEach((image, i) => {
      image.src = BLANK;
      image.style.cssText = `width: ${places[i]!.width}px; height: ${places[i]!.height}px; max-width: none; max-height: none;`;
    });
    const html = `<div xmlns="http://www.w3.org/1999/xhtml" dir="rtl"><style>${styles.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</style>${new XMLSerializer().serializeToString(copy)}</div>`;

    const result: PageImage[] = [];
    const cuts = paginate(blocks, HEIGHT);
    for (const [i, [first, last]] of cuts.entries()) {
      // Each page takes a little of the empty space around it, so that a line at the edge is never clipped.
      const above = Math.min(10, Math.max(0, first - (cuts[i - 1]?.[1] ?? first - 20)) / 2);
      const below = Math.min(10, Math.max(0, (cuts[i + 1]?.[0] ?? last + 20) - last) / 2);
      const top = first - above;
      const bottom = last + below;
      const height = Math.ceil(bottom - top);
      const start = PAGE.top - above;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH * SHARPNESS}" height="${height * SHARPNESS}" viewBox="0 ${top} ${WIDTH} ${height}"><foreignObject x="0" y="0" width="${WIDTH}" height="${total}">${html}</foreignObject></svg>`;
      const text = await picture(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
      const canvas = document.createElement("canvas");
      canvas.width = PAGE.width * SHARPNESS;
      canvas.height = PAGE.height * SHARPNESS;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.scale(SHARPNESS, SHARPNESS);
      context.drawImage(text, PAGE.side, start, WIDTH, height);
      places.forEach((place, n) => {
        if (place.bottom > top && place.top < bottom) context.drawImage(pictures[n]!, PAGE.side + place.left, start + place.top - top, place.width, place.height);
      });
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
      if (!blob) throw new Error("page too large");
      result.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height });
      canvas.width = canvas.height = 0; // phones free canvas memory late otherwise
    }
    return pdfOfImages(result);
  } finally {
    frame.remove();
    urls.forEach((url) => URL.revokeObjectURL(url));
  }
}
