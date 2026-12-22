import { formatRange } from "../lib/dates";
import { documentsOf } from "../lib/documents";
import { openFile } from "../lib/files";
import type { Store } from "../lib/store";
import type { Data, Run } from "../useData";

/** Every report and travel request, from all conferences, in one place. */
export function AllReports({ store, run, data }: { store: Store; run: Run; data: Data }) {
  const entries = documentsOf(data.conferences, data.forms, data.files);
  return (
    <main className="page">
      <a href="#">כל הכנסים</a>
      <h1>הדו״חות שלי</h1>
      {!entries.length && <p className="empty">כאן יופיעו דו״חות הנסיעה, דו״חות ההוצאות, בקשות הנסיעה והיומנים של כל הכנסים.</p>}
      {entries.map(({ conference: c, links, copies }) => (
        <section key={c.id}>
          <div>
            <h2><bdi>{c.name}</bdi></h2>
            <p className="hint">{[formatRange(c.start_date, c.end_date), c.city].filter(Boolean).join(", ")}</p>
          </div>
          <ul className="rows">
            {links.map(({ title, tab }) => <li key={tab}><a className="row" href={`#/${c.id}/${tab}`}><strong>{title}</strong></a></li>)}
            {copies.map((f) => (
              <li key={f.id}><button className="row" onClick={() => openFile(store, run, f)}><span><strong><bdi>{f.name}</bdi></strong><small>עותק שמור</small></span></button></li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
