import type { MasterySnapshot } from "./persistence";
import { pickRandom, type Rng } from "./rounds";
import type { Direction, MapDef, MasteryDirection, MasteryOrder, MasteryUnit, Question } from "./types";

export function unitKey(unit: Pick<MasteryUnit, "calloutId" | "direction">): string {
  return `${unit.direction}:${unit.calloutId}`;
}

export function directionsFor(direction: MasteryDirection): readonly Direction[] {
  return direction === "both"
    ? ["callout-to-zone", "zone-to-callout"]
    : [direction];
}

export function requiredUnits(map: MapDef, direction: MasteryDirection): MasteryUnit[] {
  const units: MasteryUnit[] = [];
  const directions = directionsFor(direction);
  for (const callout of map.callouts) {
    for (const unitDirection of directions) {
      units.push({ calloutId: callout.id, direction: unitDirection });
    }
  }
  return units;
}

export function remainingUnits(
  map: MapDef,
  direction: MasteryDirection,
  masteredKeys: ReadonlySet<string>,
): MasteryUnit[] {
  return requiredUnits(map, direction).filter((unit) => !masteredKeys.has(unitKey(unit)));
}

export function selectMasteryQuestion(
  map: MapDef,
  direction: MasteryDirection,
  masteredKeys: ReadonlySet<string>,
  lastUnitKey: string | null,
  rng: Rng = Math.random,
  order: MasteryOrder = "mixed",
): Question | null {
  const remaining = remainingUnits(map, direction, masteredKeys);
  if (remaining.length === 0) return null;

  let pool = remaining;
  if (order === "sequential" && direction === "both") {
    const firstDirection = remaining.filter((unit) => unit.direction === "callout-to-zone");
    pool = firstDirection.length > 0 ? firstDirection : remaining;
  }

  let candidates = pool.filter((unit) => unitKey(unit) !== lastUnitKey);
  if (candidates.length === 0) candidates = pool;

  if (direction === "both" && lastUnitKey) {
    const separator = lastUnitKey.indexOf(":");
    const lastCalloutId = separator >= 0 ? lastUnitKey.slice(separator + 1) : null;
    if (lastCalloutId) {
      const differentCallout = candidates.filter((unit) => unit.calloutId !== lastCalloutId);
      if (differentCallout.length > 0) candidates = differentCallout;
    }
  }

  const picked = pickRandom(candidates, rng);
  return { calloutId: picked.calloutId, direction: picked.direction };
}

export interface MasteryProgress {
  masteredCallouts: number;
  totalCallouts: number;
  masteredUnits: number;
  totalUnits: number;
}

export function masteryProgress(
  map: MapDef,
  direction: MasteryDirection,
  masteredKeys: ReadonlySet<string>,
): MasteryProgress {
  const directions = directionsFor(direction);
  let masteredCallouts = 0;
  for (const callout of map.callouts) {
    const done = directions.every((unitDirection) =>
      masteredKeys.has(unitKey({ calloutId: callout.id, direction: unitDirection })),
    );
    if (done) masteredCallouts += 1;
  }
  const required = requiredUnits(map, direction);
  const masteredUnits = required.filter((unit) => masteredKeys.has(unitKey(unit))).length;
  return {
    masteredCallouts,
    totalCallouts: map.callouts.length,
    masteredUnits,
    totalUnits: required.length,
  };
}

export function isMasteryComplete(
  map: MapDef,
  direction: MasteryDirection,
  masteredKeys: ReadonlySet<string>,
): boolean {
  return remainingUnits(map, direction, masteredKeys).length === 0;
}

/** The FR PRO and default lists hold different callouts, so a saved question may not exist in the active one. */
export function ensureMasteryQuestion(
  snapshot: MasterySnapshot,
  map: MapDef,
  order: MasteryOrder,
  rng: Rng = Math.random,
): MasterySnapshot {
  const current = snapshot.currentQuestion;
  if (current && map.callouts.some((callout) => callout.id === current.calloutId)) return snapshot;
  const mastered = new Set(snapshot.masteredKeys);
  return {
    ...snapshot,
    phase: "question",
    lastEvaluation: null,
    currentQuestion:
      selectMasteryQuestion(map, "both", mastered, snapshot.lastUnitKey, rng, order) ??
      selectMasteryQuestion(map, "both", new Set(), snapshot.lastUnitKey, rng, order),
  };
}
