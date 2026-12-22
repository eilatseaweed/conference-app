import { useState } from "react";
import { CURRENCIES } from "../lib/expenses";

const names = new Intl.DisplayNames("he", { type: "currency" });
const label = (code: string) => {
  const name = names.of(code);
  return name && name !== code ? `${code} ${name}` : code;
};
const OTHER = "other";

/** A currency from the list, or any other one by its three-letter code. */
export function CurrencySelect({ value, onChange, title = "מטבע" }: { value: string; onChange: (code: string) => void; title?: string }) {
  const [typed, setTyped] = useState<string>();
  return (
    <div className="currency">
      <label>מטבע
        <select aria-label={title} value={typed === undefined ? value : OTHER} onChange={(e) => {
          if (e.target.value === OTHER) return setTyped("");
          setTyped(undefined);
          onChange(e.target.value);
        }}>
          {[...new Set([value, ...CURRENCIES])].map((c) => <option key={c} value={c}>{label(c)}</option>)}
          <option value={OTHER}>מטבע אחר…</option>
        </select>
      </label>
      {typed !== undefined && (
        <label>קוד המטבע, 3 אותיות
          <input dir="ltr" autoCapitalize="characters" autoComplete="off" maxLength={3} pattern="[A-Z]{3}" placeholder="CZK" required value={typed}
            onChange={(e) => {
              const code = e.target.value.toUpperCase();
              setTyped(code);
              if (/^[A-Z]{3}$/.test(code)) onChange(code);
            }} />
        </label>
      )}
    </div>
  );
}
