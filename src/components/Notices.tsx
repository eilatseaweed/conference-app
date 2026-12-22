/** Shabbat and holiday notices. Announced when they change, because they follow the dates being typed. */
export function Notices({ items }: { items: string[] }) {
  return (
    <div aria-live="polite">
      {items.length > 0 && <ul className="holy-notices">{items.map((text) => <li key={text}>{text}</li>)}</ul>}
    </div>
  );
}
