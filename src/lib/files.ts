import type { Run } from "../useData";
import { MAX_FILE_BYTES, type Store, type User } from "./store";
import type { FileCategory, StoredFile } from "./types";

export const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}KB` : `${(bytes / 1024 / 1024).toFixed(1)}MB`;

export const MAX_EDGE = 2200;

/** Phone photos are 3 to 10MB. This keeps poster text legible at a fraction of the size. */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.type === "image/svg+xml") return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    // A format this browser cannot decode is stored as it is.
    return file;
  }
}

type Target = { conference_id: string; category: FileCategory; capture_id?: string };

/** Takes the files out of an input and empties it, so the same photo can be chosen again. */
export function takeFiles(input: HTMLInputElement): File[] {
  const files = [...(input.files ?? [])];
  input.value = "";
  return files;
}

/** Uploads a file and records it. If the record fails, the upload is removed again. */
export async function saveFile(store: Store, user: User, original: File, target: Target): Promise<StoredFile> {
  // The person's own poster or slides are kept untouched; only photos of things are shrunk.
  const shrink = target.category === "receipt" || target.category === "capture";
  const file = shrink ? await shrinkPhoto(original) : original;
  if (file.size > MAX_FILE_BYTES) throw new Error("הקובץ גדול מ־50MB.");
  // Storage keys must be plain ASCII, so the original name lives only in the table.
  const extension = /\.([a-z0-9]{1,8})$/i.exec(file.name)?.[1]?.toLowerCase() ?? "bin";
  const path = `${user.id}/${target.conference_id}/${crypto.randomUUID()}.${extension}`;
  await store.putBlob(path, file);
  try {
    // capture_id is sent only when set, so plain uploads also work before the database update.
    const row = { ...target, name: file.name, path, mime: file.type, size: file.size };
    const [saved] = await store.insert("files", [row as Omit<StoredFile, "id">]);
    return saved!;
  } catch (error) {
    await store.removeBlobs([path]).catch(() => {});
    throw error;
  }
}

export async function removeFiles(store: Store, files: StoredFile[]) {
  await store.removeBlobs(files.map((f) => f.path));
  for (const file of files) await store.remove("files", file.id);
}

export function openFile(store: Store, run: Run, file: StoredFile) {
  // The tab must open during the tap itself, or phones block it as a popup.
  const tab = window.open("", "_blank");
  void run(async () => {
    try {
      const url = await store.blobUrl(file.path);
      if (tab) tab.location.href = url;
      else location.href = url;
    } catch (error) {
      tab?.close();
      throw error;
    }
  });
}
