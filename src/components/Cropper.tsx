import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { dragBox, FULL, type Box, type Handle } from "../lib/crop";
import { MAX_EDGE } from "../lib/files";

type Job = { file: File; picture: HTMLCanvasElement; position: string; done: (result: File | null) => void };
// Enough detail for a tight crop of a large photo, without exhausting the phone's memory.
const WORKING_EDGE = 3600;

function draw(source: CanvasImageSource, width: number, height: number, scale: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function decode(file: File): Promise<HTMLCanvasElement | null> {
  if (!file.type.startsWith("image/")) return null;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const canvas = draw(bitmap, bitmap.width, bitmap.height, Math.min(1, WORKING_EDGE / Math.max(bitmap.width, bitmap.height)));
    bitmap.close();
    return canvas;
  } catch {
    return null;
  }
}

/**
 * Shows the crop screen for each photo in turn. Returns the photos to keep: cancelled ones are left out,
 * and files that are not photos (such as a PDF receipt) pass through unchanged.
 */
export function useCropper(): [(files: File[]) => Promise<File[]>, ReactNode] {
  const [job, setJob] = useState<Job | null>(null);
  const cropAll = useCallback(async (files: File[]) => {
    const kept: File[] = [];
    for (const [i, file] of files.entries()) {
      const picture = await decode(file);
      const position = files.length > 1 ? ` ${i + 1} מתוך ${files.length}` : "";
      const result = picture ? await new Promise<File | null>((done) => setJob({ file, picture, position, done })) : file;
      setJob(null);
      if (result) kept.push(result);
    }
    return kept;
  }, []);
  return [cropAll, job && <CropScreen key={job.file.name + job.position} job={job} />];
}

function CropScreen({ job }: { job: Job }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [picture, setPicture] = useState(job.picture);
  const [turned, setTurned] = useState(false);
  const [box, setBox] = useState<Box>(FULL);
  const drag = useRef<{ handle: Handle; x: number; y: number; box: Box } | null>(null);
  const view = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    const canvas = view.current!;
    canvas.width = picture.width;
    canvas.height = picture.height;
    canvas.getContext("2d")!.drawImage(picture, 0, 0);
  }, [picture]);

  function start(e: PointerEvent<HTMLElement>) {
    const handle = (e.target as HTMLElement).dataset.handle as Handle | undefined;
    if (!handle || drag.current) return;
    stage.current!.setPointerCapture(e.pointerId);
    drag.current = { handle, x: e.clientX, y: e.clientY, box };
  }
  function move(e: PointerEvent<HTMLElement>) {
    if (!drag.current) return;
    const size = stage.current!.getBoundingClientRect();
    const { handle, x, y, box: from } = drag.current;
    setBox(dragBox(from, handle, (e.clientX - x) / size.width, (e.clientY - y) / size.height));
  }
  const end = () => { drag.current = null; };

  function rotate() {
    const canvas = document.createElement("canvas");
    canvas.width = picture.height;
    canvas.height = picture.width;
    const context = canvas.getContext("2d")!;
    context.translate(canvas.width, 0);
    context.rotate(Math.PI / 2);
    context.drawImage(picture, 0, 0);
    setPicture(canvas);
    setBox(FULL);
    setTurned(true);
  }

  function save() {
    const width = box.w * picture.width;
    const height = box.h * picture.height;
    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext("2d")!.drawImage(picture, box.x * picture.width, box.y * picture.height, width, height, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      job.done(blob ? new File([blob], job.file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : job.file);
    }, "image/jpeg", 0.85);
  }

  const percent = (n: number) => `${n * 100}%`;
  const changed = turned || box.w < 1 || box.h < 1;
  return (
    <dialog ref={dialog} className="cropper" aria-label="חיתוך התמונה" onCancel={(e) => { e.preventDefault(); job.done(null); }}
      onClose={(e) => { if (!e.currentTarget.open) job.done(null); }}>
      <div className="crop-head"><h2>חיתוך התמונה{job.position}</h2><button type="button" className="quiet" onClick={rotate}>סיבוב</button></div>
      <p className="hint">גוררים את הפינות אל שולי הקבלה או הפוסטר.</p>
      <div className="crop-area">
        {/* Positions are physical, so this part is laid out left to right. */}
        <div ref={stage} className="crop-stage" dir="ltr" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
          <canvas ref={view} />
          <div className="crop-shade"><div style={{ left: percent(box.x), top: percent(box.y), width: percent(box.w), height: percent(box.h) }} /></div>
          <div className="crop-box" data-handle="move" style={{ left: percent(box.x), top: percent(box.y), width: percent(box.w), height: percent(box.h) }}>
            {(["nw", "ne", "sw", "se"] as const).map((corner) => <i key={corner} data-handle={corner} className={corner} />)}
          </div>
        </div>
      </div>
      <div className="actions">
        <button type="button" className="primary" disabled={!changed} onClick={save}>שמירת החיתוך</button>
        <button type="button" onClick={() => job.done(job.file)}>בלי חיתוך</button>
        <button type="button" className="quiet" onClick={() => job.done(null)}>ביטול</button>
      </div>
    </dialog>
  );
}
