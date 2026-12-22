import { useState } from "react";
import { safeUrl } from "../lib/schedule";
import type { Store } from "../lib/store";
import { ISAP_2027 } from "../lib/templates";
import { PLACE_KINDS, type Conference, type Draft, type Place, type PlaceKind } from "../lib/types";
import type { Run } from "../useData";
import { Dialog } from "./Dialog";

const map = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
const transit = (query: string) => `https://www.google.com/maps/dir/?api=1&travelmode=transit&destination=${encodeURIComponent(query)}`;

type Props = { store: Store; run: Run; conference: Conference; places: Place[] };

export function Destination({ store, run, conference: c, places }: Props) {
  const [editing, setEditing] = useState<Place | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const area = [c.city, c.country].filter(Boolean).join(", ");
  const venue = [c.venue, area].filter(Boolean).join(", ");
  const isIsap = c.name === ISAP_2027.conference.name && c.start_date === ISAP_2027.conference.start_date;

  async function addSuggestions() {
    setBusy(true);
    await run(() => store.insert("places", ISAP_2027.places.map((p) => ({ ...p, conference_id: c.id }))));
    setBusy(false);
  }

  return (
    <>
      {area && (
        <section>
          <h2>במפה</h2>
          <div className="actions">
            <a className="button" href={map(venue)} target="_blank" rel="noreferrer">מקום הכנס</a>
            <a className="button" href={transit(venue)} target="_blank" rel="noreferrer">תחבורה ציבורית לכנס</a>
            <a className="button" href={map(`hotels near ${venue}`)} target="_blank" rel="noreferrer">מלונות</a>
            <a className="button" href={map(`restaurants near ${venue}`)} target="_blank" rel="noreferrer">מסעדות</a>
            <a className="button" href={map(`tourist attractions in ${area}`)} target="_blank" rel="noreferrer">מה לעשות</a>
          </div>
        </section>
      )}
      {(Object.keys(PLACE_KINDS) as PlaceKind[]).map((kind) => {
        const items = places.filter((p) => p.kind === kind);
        return items.length > 0 && (
          <section key={kind}>
            <h2>{PLACE_KINDS[kind]}</h2>
            <ul className="rows">
              {items.map((p) => {
                const link = safeUrl(p.link);
                return (
                  <li key={p.id} className="place">
                    <div className="top"><strong><bdi>{p.name}</bdi></strong><button className="quiet" aria-label={`עריכת ${p.name}`} onClick={() => setEditing(p)}>עריכה</button></div>
                    {p.notes && <p>{p.notes}</p>}
                    {(p.address || link) && (
                      <p className="links">
                        {p.address && <><a href={map(p.address)} target="_blank" rel="noreferrer">מפה</a><a href={transit(p.address)} target="_blank" rel="noreferrer">איך מגיעים</a></>}
                        {link && <a href={link} target="_blank" rel="noreferrer">אתר</a>}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {!places.length && <p className="empty">כאן שומרים מלון, מסעדות, תחבורה ומקומות לבקר בהם.</p>}
      <div className="actions">
        <button className="primary" onClick={() => setEditing("new")}>הוספת מקום</button>
        {!places.length && isIsap && <button disabled={busy} onClick={() => void addSuggestions()}>הצעות לפרת׳</button>}
      </div>
      {editing && <PlaceForm store={store} run={run} conference={c} place={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function PlaceForm({ store, run, conference, place, onClose }: { store: Store; run: Run; conference: Conference; place?: Place; onClose: () => void }) {
  function submit(form: FormData) {
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const draft: Draft<Place> = {
      conference_id: conference.id, kind: text("kind") as PlaceKind, name: text("name"),
      address: text("address"), link: text("link"), notes: text("notes"),
    };
    return run(() => place ? store.update("places", place.id, draft) : store.insert("places", [draft]));
  }
  return (
    <Dialog title={place ? "עריכת מקום" : "מקום חדש"} onClose={onClose} onSubmit={submit}
      onDelete={place && { confirm: `למחוק את ${place.name}?`, run: () => run(() => store.remove("places", place.id)) }}>
      <label>סוג
        <select name="kind" defaultValue={place?.kind ?? "lodging"}>
          {Object.entries(PLACE_KINDS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label>שם<input name="name" dir="auto" defaultValue={place?.name} pattern=".*\S.*" required /></label>
      <label>כתובת או שם לחיפוש במפה<input name="address" dir="auto" defaultValue={place?.address} /></label>
      <label>אתר<input name="link" dir="ltr" inputMode="url" defaultValue={place?.link} /></label>
      <label>הערות<textarea name="notes" rows={3} defaultValue={place?.notes} /></label>
    </Dialog>
  );
}
