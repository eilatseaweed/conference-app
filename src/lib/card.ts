/** What a user chose to put on their own card. Empty fields are left out of the code. */
export type Card = {
  name: string; role: string; organization: string; phone: string; email: string; website: string; link: string; note: string;
};
export const emptyCard = (name = "", email = ""): Card => ({ name, role: "", organization: "", phone: "", email, website: "", link: "", note: "" });

const escape = (text: string) => text.trim().replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
const address = (text: string) => (/^[a-z][a-z0-9+.-]*:/i.test(text.trim()) ? text.trim() : `https://${text.trim()}`);

/** A vCard: the phone that scans it offers to save a contact. Version 3.0 is the one both Android and iPhone read well. */
export function vCard(card: Card): string {
  const words = card.name.trim().split(/\s+/);
  const family = words.length > 1 ? words.pop()! : "";
  const lines = [
    "BEGIN:VCARD", "VERSION:3.0",
    `N:${escape(family)};${escape(words.join(" "))};;;`,
    `FN:${escape(card.name)}`,
    card.role.trim() && `TITLE:${escape(card.role)}`,
    card.organization.trim() && `ORG:${escape(card.organization)}`,
    card.phone.trim() && `TEL;TYPE=CELL:${card.phone.replace(/[^\d+*#]/g, "")}`,
    card.email.trim() && `EMAIL:${escape(card.email)}`,
    card.website.trim() && `URL:${address(card.website)}`,
    card.link.trim() && `URL:${address(card.link)}`,
    card.note.trim() && `NOTE:${escape(card.note)}`,
    "END:VCARD",
  ];
  return lines.filter(Boolean).join("\r\n");
}
/** Beyond this the squares get too small to scan easily from another phone. */
export const isCrowded = (text: string) => new TextEncoder().encode(text).length > 420;
