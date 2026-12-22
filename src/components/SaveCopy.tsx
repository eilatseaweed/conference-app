import { useState } from "react";
import { today } from "../lib/dates";
import { copyName, DOCUMENTS } from "../lib/documents";
import { documentPdf } from "../lib/documentPdf";
import { removeFiles, saveFile } from "../lib/files";
import type { Store, User } from "../lib/store";
import type { Conference, StoredFile } from "../lib/types";
import type { Run } from "../useData";

type Props = { store: Store; user: User; run: Run; conference: Conference; files: StoredFile[]; kind: keyof typeof DOCUMENTS; disabled?: boolean };

/** Keeps the document as it is now in the conference's files. Saving again on the same day replaces that day's copy. */
export function SaveCopy({ store, user, run, conference, files, kind, disabled }: Props) {
  const [state, setState] = useState<"" | "busy" | "saved" | "failed">("");
  const name = copyName(DOCUMENTS[kind], conference.name, today());

  async function save() {
    setState("busy");
    let pdf: Blob;
    try {
      pdf = await documentPdf(document.querySelector<HTMLElement>(".form-doc")!);
    } catch {
      setState("failed");
      return;
    }
    const older = files.filter((f) => f.conference_id === conference.id && f.category === "travel" && f.name === name);
    const ok = await run(async () => {
      await saveFile(store, user, new File([pdf], name, { type: "application/pdf" }), { conference_id: conference.id, category: "travel" });
      await removeFiles(store, older);
    });
    setState(ok ? "saved" : "");
  }

  return (
    <>
      <button disabled={disabled || state === "busy"} onClick={() => void save()}>{state === "busy" ? "שומר עותק…" : "שמירת עותק בקבצים"}</button>
      {state === "saved" && <p role="status">העותק נשמר <a href={`#/${conference.id}/files`}>בקבצים של הכנס</a>. אחרי שינוי בטופס צריך לשמור שוב.</p>}
      {state === "failed" && <p role="alert" className="late">לא הצלחתי ליצור את הקובץ כאן. אפשר לשמור כ־PDF בכפתור הראשון, ולהעלות את הקובץ בלשונית קבצים.</p>}
    </>
  );
}
