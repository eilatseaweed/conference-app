import { useCallback, useEffect, useState } from "react";
import { AllReports } from "./components/AllReports";
import { ConferencePage } from "./components/ConferencePage";
import { Home } from "./components/Home";
import { MyCard } from "./components/MyCard";
import { SignIn } from "./components/SignIn";
import type { Store, User } from "./lib/store";
import { useData, type Data } from "./useData";

export function App({ store }: { store: Store }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    store.currentUser().then(setUser, () => setUser(null));
    return store.onUserChange((next) =>
      setUser((current) => (current?.id === next?.id ? current : next)),
    );
  }, [store]);

  if (user === undefined) return <p className="loading">טוען…</p>;
  if (!user) return <SignIn store={store} />;
  return <Workspace key={user.id} store={store} user={user} onUser={setUser} />;
}

function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => {
      setHash(location.hash);
      scrollTo(0, 0);
    };
    addEventListener("hashchange", update);
    return () => removeEventListener("hashchange", update);
  }, []);
  return hash;
}

const dataOf = (data: Data, id: string): Data => {
  const mine = <T extends { conference_id: string }>(rows: T[]) => rows.filter((row) => row.conference_id === id);
  return {
    conferences: data.conferences,
    events: mine(data.events), tasks: mine(data.tasks), files: mine(data.files),
    expenses: mine(data.expenses), captures: mine(data.captures), places: mine(data.places),
    institutions: data.institutions, forms: mine(data.forms), cards: data.cards,
  };
};

function errorText(error: unknown) {
  if (!navigator.onLine) return "אין חיבור לאינטרנט. השינוי לא נשמר.";
  return `הפעולה נכשלה: ${error instanceof Error ? error.message : String(error)}`;
}

function Workspace({ store, user, onUser }: { store: Store; user: User; onUser: (user: User) => void }) {
  const [error, setError] = useState("");
  const onError = useCallback((e: unknown) => setError(errorText(e)), []);
  const { data, run, reload } = useData(store, user.id, onError);
  const [, id, tab, item] = useHash().split("/");
  const conference = data?.conferences.find((c) => c.id === id);

  return (
    <>
      {error && (
        <div className="toast" role="alert">
          <span>{error}</span>
          <button onClick={() => { setError(""); reload().catch(onError); }}>רענון</button>
        </div>
      )}
      {!data ? (
        !error && <p className="loading">טוען…</p>
      ) : conference ? (
        <ConferencePage
          key={conference.id}
          store={store}
          user={user}
          onUser={onUser}
          run={run}
          conference={conference}
          tab={tab}
          item={item}
          data={dataOf(data, conference.id)}
        />
      ) : id === "reports" ? (
        <AllReports store={store} run={run} data={data} />
      ) : id === "card" ? (
        <MyCard store={store} user={user} run={run} data={data} />
      ) : (
        <Home reload={reload} store={store} user={user} onUser={onUser} data={data} run={run} />
      )}
    </>
  );
}
