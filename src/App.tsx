import { useCallback, useEffect, useState } from "react";
import { ConferencePage } from "./components/ConferencePage";
import { Home } from "./components/Home";
import { SignIn } from "./components/SignIn";
import type { Store, User } from "./lib/store";
import { useData } from "./useData";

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
  return <Workspace key={user.id} store={store} user={user} />;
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

function errorText(error: unknown) {
  if (!navigator.onLine) return "אין חיבור לאינטרנט. השינוי לא נשמר.";
  return `הפעולה נכשלה: ${error instanceof Error ? error.message : String(error)}`;
}

function Workspace({ store, user }: { store: Store; user: User }) {
  const [error, setError] = useState("");
  const onError = useCallback((e: unknown) => setError(errorText(e)), []);
  const { data, run, reload } = useData(store, onError);
  const [, id, tab] = useHash().split("/");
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
          run={run}
          conference={conference}
          tab={tab}
          events={data.events.filter((e) => e.conference_id === conference.id)}
          tasks={data.tasks.filter((t) => t.conference_id === conference.id)}
          files={data.files.filter((f) => f.conference_id === conference.id)}
        />
      ) : (
        <Home store={store} user={user} data={data} run={run} />
      )}
    </>
  );
}
