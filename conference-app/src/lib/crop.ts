/** Fractions of the picture, from its top left corner. */
export type Box = { x: number; y: number; w: number; h: number };
export type Handle = "move" | "nw" | "ne" | "sw" | "se";
export const FULL: Box = { x: 0, y: 0, w: 1, h: 1 };
const SMALLEST = 0.08;
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** The box after dragging one handle by a distance, kept inside the picture. */
export function dragBox(box: Box, handle: Handle, dx: number, dy: number): Box {
  if (handle === "move") return { ...box, x: clamp(box.x + dx, 0, 1 - box.w), y: clamp(box.y + dy, 0, 1 - box.h) };
  let [left, top, right, bottom] = [box.x, box.y, box.x + box.w, box.y + box.h];
  if (handle.endsWith("w")) left = clamp(left + dx, 0, right - SMALLEST);
  else right = clamp(right + dx, left + SMALLEST, 1);
  if (handle.startsWith("n")) top = clamp(top + dy, 0, bottom - SMALLEST);
  else bottom = clamp(bottom + dy, top + SMALLEST, 1);
  return { x: left, y: top, w: right - left, h: bottom - top };
}
