/** Reads one file out of a zip archive, which is what a .docx is. */
async function unzip(archive: ArrayBuffer, wanted: string): Promise<string | null> {
  const view = new DataView(archive);
  const bytes = new Uint8Array(archive);
  // The directory is listed at the end of the archive, before an optional comment.
  let end = archive.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return null;
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0 && view.getUint32(at, true) === 0x02014b50; left--) {
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (name === wanted) {
      const header = view.getUint32(at + 42, true);
      const start = header + 30 + view.getUint16(header + 26, true) + view.getUint16(header + 28, true);
      const content = new Blob([bytes.subarray(start, start + view.getUint32(at + 20, true))]);
      if (view.getUint16(at + 10, true) === 0) return content.text();
      return new Response(content.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return null;
}

/** The text of a Word document, one line per paragraph. Pictures and design are not carried over. */
export async function wordText(file: File): Promise<string> {
  const failed = new Error("לא הצלחתי לקרוא את קובץ ה־Word. אפשר לשמור אותו כ־PDF ולצרף.");
  const xml = await file.arrayBuffer().then((data) => unzip(data, "word/document.xml")).catch(() => null);
  if (!xml) throw failed;
  const lines = new Map<Element, string>();
  const pieces: Record<string, (e: Element) => string> = {
    "w:p": () => "", "w:t": (e) => e.textContent ?? "", "w:tab": () => " ", "w:br": () => "\n", "w:cr": () => "\n",
  };
  for (const element of new DOMParser().parseFromString(xml, "application/xml").querySelectorAll("*")) {
    const piece = pieces[element.nodeName];
    // Text boxes are stored twice; the fallback is the copy for old versions of Word.
    if (!piece || element.closest("Fallback") || element.parentElement?.nodeName === "w:tabs") continue;
    const paragraph = element.closest("p");
    if (paragraph) lines.set(paragraph, (lines.get(paragraph) ?? "") + piece(element));
  }
  const text = [...lines.values()].map((line) => line.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw failed;
  return text;
}
