// Records speech and keeps every few seconds on the phone until the upload succeeds,
// so a closed tab, a dead battery or bad conference Wi-Fi does not lose a lecture.
const DB = "conf-recordings";
export type SavedRecording = { captureId: string; started: number; mime: string; parts: Blob[] };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("parts", { autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
type Part = { captureId: string; started: number; mime: string; blob: Blob };

async function savePart(part: Part) {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("parts", "readwrite");
    tx.objectStore("parts").add(part);
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
  db.close();
}

export async function savedRecordings(captureId: string): Promise<SavedRecording[]> {
  const db = await open();
  const parts = await new Promise<Part[]>((resolve, reject) => {
    const request = db.transaction("parts").objectStore("parts").getAll();
    request.onsuccess = () => resolve(request.result as Part[]);
    request.onerror = () => reject(request.error);
  });
  db.close();
  const found = new Map<number, SavedRecording>();
  for (const { blob, ...meta } of parts.filter((p) => p.captureId === captureId)) {
    if (!found.has(meta.started)) found.set(meta.started, { ...meta, parts: [] });
    found.get(meta.started)!.parts.push(blob);
  }
  return [...found.values()];
}

export async function forgetRecording(captureId: string, started: number) {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("parts", "readwrite");
    const cursor = tx.objectStore("parts").openCursor();
    cursor.onsuccess = () => {
      const at = cursor.result;
      if (!at) return;
      const part = at.value as Part;
      if (part.captureId === captureId && part.started === started) at.delete();
      at.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export const canRecord = () => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

export type Recording = { started: number; stop: () => Promise<void> };

/** onEnd also fires when the phone ends the recording by itself, for example for a call. */
export async function record(captureId: string, onEnd: (error?: unknown) => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mime = ["audio/webm;codecs=opus", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
  // 32 kbit/s is clear for speech and about 14MB an hour.
  const recorder = new MediaRecorder(stream, { ...(mime && { mimeType: mime }), audioBitsPerSecond: 32_000 });
  const started = Date.now();
  let writes: Promise<unknown> = Promise.resolve();
  let failure: unknown;
  recorder.ondataavailable = ({ data }) => {
    if (data.size) {
      const part = { captureId, started, mime: recorder.mimeType, blob: data };
      writes = writes.then(() => savePart(part)).catch((error: unknown) => { failure = error; if (recorder.state !== "inactive") recorder.stop(); });
    }
  };
  // Keep the screen on; phones may suspend a page in the background.
  let lock: { release: () => Promise<void> } | undefined;
  const keepAwake = () => {
    if (document.visibilityState === "visible")
      navigator.wakeLock?.request("screen").then((l) => { lock = l; }, () => {});
  };
  keepAwake();
  document.addEventListener("visibilitychange", keepAwake);
  const ended = new Promise<void>((resolve) => {
    recorder.onstop = async () => {
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release().catch(() => {});
      stream.getTracks().forEach((t) => t.stop());
      await writes;
      onEnd(failure);
      resolve();
    };
  });
  recorder.start(5000);
  return { started, stop: () => { if (recorder.state !== "inactive") recorder.stop(); return ended; } };
}

export function recordingFile(recording: SavedRecording): File {
  const type = recording.mime.split(";")[0] || "audio/webm";
  const time = new Date(recording.started).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" }).replace(/[/:]/g, ".");
  return new File(recording.parts, `הקלטה ${time}.${type === "audio/mp4" ? "m4a" : "webm"}`, { type });
}
