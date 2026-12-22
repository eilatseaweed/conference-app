import { useEffect, useState } from "react";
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

export function Media({ store, file, alt }: { store: Store; file: StoredFile; alt: string }) {
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    linkFor(store, file.path).then((u) => current && setUrl(u), () => current && setFailed(true));
    return () => { current = false; };
  }, [store, file.path]);
  if (failed) return <span className="hint">הקובץ לא נטען</span>;
  if (file.mime.startsWith("audio/")) return <audio controls preload="none" src={url} aria-label={file.name} />;
  return url ? <img src={url} alt={alt} /> : <span className="photo-wait" />;
}
export const isPhoto = (f: StoredFile) => f.mime.startsWith("image/");
