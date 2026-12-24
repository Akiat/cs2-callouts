import type { Direction, MapDef, Question } from "./types";

export type Rng = () => number;

export const CLASSIC_ROUND_SIZE = 10;
export const REVERSE_ROUND_SIZE = 40;

export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const target = Math.floor(rng() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

export function pickRandom<T>(items: readonly T[], rng: Rng = Math.random): T {
  return items[Math.floor(rng() * items.length)];
}

export function generateFixedRound(
  map: MapDef,
  direction: Direction,
  size: number,
  rng: Rng = Math.random,
): Question[] {
  if (size <= 0 || map.callouts.length === 0) return [];

  const questions: Question[] = [];
  let previousCalloutId: string | null = null;

  while (questions.length < size) {
    const cycle = shuffle(map.callouts, rng);
    if (cycle.length > 1 && cycle[0].id === previousCalloutId) {
      [cycle[0], cycle[1]] = [cycle[1], cycle[0]];
    }

    for (const callout of cycle) {
      if (questions.length >= size) break;
      questions.push({ calloutId: callout.id, direction });
      previousCalloutId = callout.id;
    }
  }

  return questions;
}
