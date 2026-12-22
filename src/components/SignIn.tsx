import { useState } from "react";
import type { Store } from "../lib/store";

export function SignIn({ store }: { store: Store }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(form: FormData) {
    setBusy(true);
    setError("");
    try {
      await store.signIn(String(form.get("email")).trim(), String(form.get("password")));
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      setError(/invalid login/i.test(message) ? "כתובת המייל או הסיסמה שגויים." : `הכניסה נכשלה: ${message}`);
      setBusy(false);
    }
  }

  return (
    <main className="signin">
      <h1>כנסים</h1>
      <form onSubmit={(e) => { e.preventDefault(); void submit(new FormData(e.currentTarget)); }}>
        <label>מייל<input name="email" type="email" dir="ltr" autoComplete="username" required /></label>
        <label>סיסמה<input name="password" type="password" dir="ltr" autoComplete="current-password" required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? "נכנס…" : "כניסה"}</button>
      </form>
    </main>
  );
}
