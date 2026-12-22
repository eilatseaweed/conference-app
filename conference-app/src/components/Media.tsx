import { useEffect, useState } from "react";
import { pdfPages } from "../lib/pdfPages";
import type { Store } from "../lib/store";
import type { StoredFile } from "../lib/types";

// Signed links last an hour; reuse them for most of it.
const links = new Map<string, { url: Promise<string>; at: number }>();
function linkFor(store: Store, path: string) {
  const known = links.get(path);
  if (known && Date.now() - known.at < 45 * 60_000) return known.url;
  const url = store.blobUrl(path);
  links.set(path, { url, at: Date.now() });
  url.catch(() => links.delete(path));
  return url;
}

type MediaProps = { store: Store; file: StoredFile; alt: string; /** Called once the file is shown, or cannot be. */ onSettled?: () => void };

export function Media({ store, file, alt, onSettled }: MediaProps) {
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    linkFor(store, file.path).then((u) => current && setUrl(u), () => current && setFailed(true));
    return () => { current = false; };
  }, [store, file.path]);
  useEffect(() => { if (failed) onSettled?.(); }, [failed]);
  if (failed) return <span className="hint">הקובץ לא נטען</span>;
  if (file.mime.startsWith("audio/")) return <audio controls preload="none" src={url} aria-label={file.name} />;
  return url ? <img src={url} alt={alt} onLoad={onSettled} onError={() => setFailed(true)} /> : <span className="photo-wait" />;
}

/** All pages of a stored PDF, as pictures, so that they print as part of the report. */
export function PdfMedia({ store, file, alt, onSettled }: MediaProps) {
  const [pages, setPages] = useState<string[]>();
  const [left, setLeft] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    let urls: string[] = [];
    linkFor(store, file.path).then(pdfPages).then((result) => {
      if (!current) return;
      urls = result.pages.map((page) => URL.createObjectURL(page));
      setPages(urls);
      setLeft(result.left);
    }).catch(() => current && setFailed(true));
    return () => {
      current = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [store, file.path]);
  useEffect(() => { if (failed) onSettled?.(); }, [failed]);
  if (failed) return <p className="late">ה־PDF לא נפתח כאן. צריך לצרף אותו בנפרד: <bdi>{file.name}</bdi></p>;
  if (!pages) return <p className="hint no-print">טוען את ה־PDF…</p>;
  return (
    <>
      {pages.map((url, i) => (
        <img key={url} src={url} alt={`${alt}, עמוד ${i + 1}`} onLoad={i === pages.length - 1 ? onSettled : undefined} />
      ))}
      {left > 0 && <p className="late">עוד {left} עמודים לא מוצגים. צריך לצרף את הקובץ בנפרד.</p>}
    </>
  );
}
export const isPhoto = (f: StoredFile) => f.mime.startsWith("image/");
/** Some phones upload a PDF without saying what it is, so the name counts too. */
export const isPdf = (f: StoredFile) => f.mime === "application/pdf" || (!isPhoto(f) && /\.pdf$/i.test(f.name));
