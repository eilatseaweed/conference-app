import { useState } from "react";
import { encode } from "uqr";
import { emptyCard, isCrowded, vCard, type Card } from "../lib/card";
import type { Store, User } from "../lib/store";
import type { Data, Run } from "../useData";
import { Dialog } from "./Dialog";
import { NAME_KEY } from "./Reports";

/** The user's own contact card, as a code that another phone scans. It is drawn here, so it also works without a network. */
export function MyCard({ store, user, run, data }: { store: Store; user: User; run: Run; data: Data }) {
  const saved = data.cards[0];
  const [editing, setEditing] = useState(false);
  const card = saved && { ...emptyCard(), ...saved.data };
  return (
    <main className="page">
      <a href="#">כל הכנסים</a>
      <h1>הכרטיס שלי</h1>
      {card ? (
        <>
          <div className="my-card">
            <Code text={vCard(card)} />
            <strong><bdi>{card.name}</bdi></strong>
            {[card.role, card.organization].filter(Boolean).map((line, i) => <span key={i}><bdi>{line}</bdi></span>)}
            {[card.phone, card.email, card.website, card.link, card.note].filter(Boolean).map((line, i) => <small key={i}><bdi>{line}</bdi></small>)}
          </div>
          <p className="hint">סורקים עם מצלמת הטלפון, והטלפון מציע לשמור איש קשר. מי שסורק מקבל את כל מה שכתוב כאן.</p>
          {isCrowded(vCard(card)) && <p className="late">יש הרבה טקסט, והקוד צפוף וקשה יותר לסריקה. כדאי לקצר.</p>}
          <div className="actions"><button onClick={() => setEditing(true)}>עריכה</button></div>
        </>
      ) : (
        <>
          <p className="empty">כרטיס ביקור עם קוד לסריקה: מי שפוגשים בכנס סורק אותו ושומר את הפרטים שלך, בלי להקליד. רק מה שממלאים נכנס לכרטיס.</p>
          <div className="actions"><button className="primary" onClick={() => setEditing(true)}>יצירת כרטיס</button></div>
        </>
      )}
      {editing && <CardForm store={store} run={run} id={saved?.id} card={card ?? emptyCard(localStorage.getItem(NAME_KEY) ?? "", user.email)} onClose={() => setEditing(false)} />}
    </main>
  );
}

function CardForm({ store, run, id, card, onClose }: { store: Store; run: Run; id?: string; card: Card; onClose: () => void }) {
  function submit(form: FormData) {
    const data = Object.fromEntries(Object.keys(emptyCard()).map((key) => [key, String(form.get(key) ?? "").trim()])) as Card;
    return run(() => (id ? store.update("cards", id, { data }) : store.insert("cards", [{ data }])));
  }
  return (
    <Dialog title="פרטי הכרטיס" onClose={onClose} onSubmit={submit}
      onDelete={id ? { confirm: "למחוק את הכרטיס?", run: () => run(() => store.remove("cards", id)) } : undefined}>
      <p className="hint">רק מה שממלאים נכנס לקוד. לכנס בחו״ל כדאי לכתוב באנגלית.</p>
      <label>שם<input name="name" dir="auto" required pattern=".*\S.*" defaultValue={card.name} /></label>
      <label>תפקיד<input name="role" dir="auto" defaultValue={card.role} /></label>
      <label>מוסד או מעבדה<input name="organization" dir="auto" defaultValue={card.organization} /></label>
      <label>טלפון, כולל קידומת בינלאומית<input name="phone" type="tel" dir="ltr" placeholder="+972" defaultValue={card.phone} /></label>
      <label>מייל<input name="email" type="email" dir="ltr" defaultValue={card.email} /></label>
      <label>אתר<input name="website" inputMode="url" dir="ltr" defaultValue={card.website} /></label>
      <label>קישור נוסף, למשל LinkedIn או ORCID<input name="link" inputMode="url" dir="ltr" defaultValue={card.link} /></label>
      <label>הערה קצרה<input name="note" dir="auto" maxLength={120} defaultValue={card.note} /></label>
    </Dialog>
  );
}

function Code({ text }: { text: string }) {
  // The light border is part of the code: scanners need it to find the edges.
  const { size, data } = encode(text, { ecc: "M", border: 4 });
  const path = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="קוד לסריקת הכרטיס" shapeRendering="crispEdges"><path fill="#fff" d={`M0 0h${size}v${size}H0z`} /><path fill="#000" d={path} /></svg>;
}
