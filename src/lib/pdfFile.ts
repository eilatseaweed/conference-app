export type PageImage = { jpeg: Uint8Array; width: number; height: number };

/** A PDF of full A4 pages, one JPEG picture on each. */
export function pdfOfImages(pages: PageImage[]): Blob {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const add = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, dictionary: string, stream?: Uint8Array) => {
    offsets[id] = length;
    add(`${id} 0 obj\n${dictionary}\n`);
    if (stream) { add("stream\n"); add(stream); add("\nendstream\n"); }
    add("endobj\n");
  };
  add("%PDF-1.4\n");
  // Three objects for each page, after the catalog and the page list: the page, its drawing and its picture.
  const first = (i: number) => 3 + i * 3;
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${first(i)} 0 R`).join(" ")}] >>`);
  pages.forEach((page, i) => {
    const id = first(i);
    const drawing = encoder.encode("q 595.28 0 0 841.89 0 0 cm /Page Do Q");
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Contents ${id + 1} 0 R /Resources << /XObject << /Page ${id + 2} 0 R >> >> >>`);
    object(id + 1, `<< /Length ${drawing.length} >>`, drawing);
    object(id + 2, `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>`, page.jpeg);
  });
  const table = length;
  const count = 3 + pages.length * 3;
  add(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) add(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  add(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

/** A piece of the document that must not be cut between pages. */
export type Block = { top: number; bottom: number; /** Starts a new page. */ starts?: boolean; /** Stays with what follows it. */ leads?: boolean };

/** Splits blocks, in order, into pages no taller than the limit. Returns the top and bottom of each page. */
export function paginate(blocks: Block[], limit: number): [number, number][] {
  const pages: [number, number][] = [];
  if (!blocks.length) return pages;
  let top = blocks[0]!.top;
  let firstOnPage = 0;
  blocks.forEach((block, i) => {
    if (i > firstOnPage && (block.starts || block.bottom - top > limit)) {
      let next = i;
      while (!block.starts && next - 1 > firstOnPage && blocks[next - 1]!.leads) next--;
      // Nothing but headings on this page: moving them all would only leave it empty.
      if (next - 1 === firstOnPage && blocks[firstOnPage]!.leads) next = i;
      pages.push([top, blocks[next - 1]!.bottom]);
      top = blocks[next]!.top;
      firstOnPage = next;
    }
    // A single block taller than a page has to be cut.
    while (block.bottom - top > limit) {
      pages.push([top, top + limit]);
      top += limit;
    }
  });
  pages.push([top, blocks.at(-1)!.bottom]);
  return pages;
}
