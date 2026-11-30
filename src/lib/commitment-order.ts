import type { Commitment } from "./types";

export function moveCommitment(items: Commitment[], id: string, direction: -1 | 1): Commitment[] {
  const index = items.findIndex((item) => item.id === id && !item.done);
  if (index < 0) return items;
  let neighbor = index + direction;
  while (neighbor >= 0 && neighbor < items.length && items[neighbor].done) neighbor += direction;
  if (neighbor < 0 || neighbor >= items.length) return items;
  const next = [...items];
  [next[index], next[neighbor]] = [next[neighbor], next[index]];
  return next;
}
