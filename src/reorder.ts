/**
 * Moves `id` one place up (-1) or down (+1) in a list arranged by hand: a
 * month's picks, the networks. The same array comes back when nothing moves.
 */
export function moveByOne<T extends { id: string }>(list: T[], id: string, delta: -1 | 1): T[] {
  const from = list.findIndex((item) => item.id === id);
  const to = from + delta;
  if (from === -1 || to < 0 || to >= list.length) return list;

  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
