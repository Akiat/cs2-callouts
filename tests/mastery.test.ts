import { describe, expect, it } from "vitest";
import {
  isMasteryComplete,
  masteryProgress,
  remainingUnits,
  requiredUnits,
  selectMasteryQuestion,
  unitKey,
} from "../src/domain/mastery";
import type { Rng } from "../src/domain/rounds";
import type { MapDef } from "../src/domain/types";
import { getMapById } from "../src/data/maps";

function seeded(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

const tinyMap: MapDef = {
  id: "tiny",
  displayName: "Tiny",
  radar: { src: "/radars/tiny.png", width: 1024, height: 1024 },
  callouts: ["a", "b", "c"].map((letter, index) => ({
    id: `tiny-${letter}`,
    name: letter.toUpperCase(),
    aliases: [],
    zone: { kind: "rect", x: 20 + index * 25, y: 50, w: 10, h: 10 },
  })),
};

describe("mastery units", () => {
  it("requires every callout once per selected direction", () => {
    const mirage = getMapById("mirage")!;
    expect(requiredUnits(mirage, "callout-to-zone")).toHaveLength(mirage.callouts.length);
    expect(requiredUnits(mirage, "zone-to-callout")).toHaveLength(mirage.callouts.length);
    expect(requiredUnits(mirage, "both")).toHaveLength(mirage.callouts.length * 2);
    expect(requiredUnits(mirage, "both")[0]).toEqual({
      calloutId: mirage.callouts[0].id,
      direction: "callout-to-zone",
    });
    expect(requiredUnits(mirage, "both")[1]).toEqual({
      calloutId: mirage.callouts[0].id,
      direction: "zone-to-callout",
    });
  });

  it("removes mastered units from the pool and keeps the rest", () => {
    const mastered = new Set([unitKey({ calloutId: "tiny-a", direction: "callout-to-zone" })]);
    const pool = remainingUnits(tinyMap, "callout-to-zone", mastered);
    expect(pool.map((unit) => unit.calloutId)).toEqual(["tiny-b", "tiny-c"]);
    expect(isMasteryComplete(tinyMap, "callout-to-zone", mastered)).toBe(false);
  });

  it("counts a callout as mastered in Both only after both directions", () => {
    const mastered = new Set([
      unitKey({ calloutId: "tiny-a", direction: "callout-to-zone" }),
      unitKey({ calloutId: "tiny-b", direction: "callout-to-zone" }),
      unitKey({ calloutId: "tiny-a", direction: "zone-to-callout" }),
    ]);
    expect(masteryProgress(tinyMap, "both", mastered)).toEqual({
      masteredCallouts: 1,
      totalCallouts: 3,
      masteredUnits: 3,
      totalUnits: 6,
    });
    expect(masteryProgress(tinyMap, "callout-to-zone", mastered)).toEqual({
      masteredCallouts: 2,
      totalCallouts: 3,
      masteredUnits: 2,
      totalUnits: 3,
    });
  });
});

describe("mastery selection", () => {
  it("never asks the same unit twice in a row while another unit remains", () => {
    const order = seeded(1);
    const first = selectMasteryQuestion(tinyMap, "callout-to-zone", new Set(), null, order)!;
    const firstKey = unitKey(first);
    const second = selectMasteryQuestion(
      tinyMap,
      "callout-to-zone",
      new Set(),
      firstKey,
      order,
    )!;
    expect(unitKey(second)).not.toBe(firstKey);

    const mastered = new Set([
      unitKey({ calloutId: "tiny-a", direction: "callout-to-zone" }),
      unitKey({ calloutId: "tiny-c", direction: "callout-to-zone" }),
    ]);
    const lastRemaining = unitKey({ calloutId: "tiny-b", direction: "callout-to-zone" });
    expect(
      unitKey(selectMasteryQuestion(tinyMap, "callout-to-zone", mastered, lastRemaining, order)!),
    ).toBe(lastRemaining);
  });

  it("prefers another callout in Both when one is available", () => {
    const saved = new Set([
      unitKey({ calloutId: "tiny-a", direction: "callout-to-zone" }),
      unitKey({ calloutId: "tiny-b", direction: "callout-to-zone" }),
      unitKey({ calloutId: "tiny-c", direction: "callout-to-zone" }),
    ]);
    const next = selectMasteryQuestion(
      tinyMap,
      "both",
      saved,
      unitKey({ calloutId: "tiny-a", direction: "callout-to-zone" }),
      seeded(3),
    )!;
    expect(next.calloutId).not.toBe("tiny-a");
    expect(next.direction).toBe("zone-to-callout");

    const onlyA = new Set([
      ...["b", "c"].flatMap((letter) => [
        unitKey({ calloutId: `tiny-${letter}`, direction: "callout-to-zone" }),
        unitKey({ calloutId: `tiny-${letter}`, direction: "zone-to-callout" }),
      ]),
    ]);
    expect(
      selectMasteryQuestion(
        tinyMap,
        "both",
        onlyA,
        unitKey({ calloutId: "tiny-a", direction: "callout-to-zone" }),
        seeded(3),
      ),
    ).toEqual({
      calloutId: "tiny-a",
      direction: "zone-to-callout",
    });
  });

  it("finishes one direction before the other in sequential order", () => {
    const order = seeded(5);
    const mastered = new Set<string>();
    const seenDirections: string[] = [];
    let lastUnitKey: string | null = null;

    for (let index = 0; index < tinyMap.callouts.length * 2; index++) {
      const next = selectMasteryQuestion(tinyMap, "both", mastered, lastUnitKey, order, "sequential")!;
      seenDirections.push(next.direction);
      mastered.add(unitKey(next));
      lastUnitKey = unitKey(next);
    }

    expect(seenDirections).toEqual([
      ...Array(tinyMap.callouts.length).fill("callout-to-zone"),
      ...Array(tinyMap.callouts.length).fill("zone-to-callout"),
    ]);
    expect(selectMasteryQuestion(tinyMap, "both", mastered, lastUnitKey, order, "sequential")).toBeNull();
  });

  it("returns no question once every required unit is mastered", () => {
    const all = new Set(requiredUnits(tinyMap, "both").map(unitKey));
    expect(selectMasteryQuestion(tinyMap, "both", all, null)).toBeNull();
    expect(isMasteryComplete(tinyMap, "both", all)).toBe(true);
  });
});

describe("full mastery simulation", () => {
  it("finishes only after every callout-direction pair is correct, with mistakes remaining in the pool", () => {
    for (const direction of ["callout-to-zone", "zone-to-callout", "both"] as const) {
      const map = getMapById("cache")!;
      const rng = seeded(2026);
      const required = requiredUnits(map, direction);
      const mastered = new Set<string>();
      const wrongOnce = new Set<string>();
      let lastUnitKey: string | null = null;
      let attempts = 0;
      let mistakes = 0;
      let completedAt = -1;

      while (attempts < 5000) {
        const pool = remainingUnits(map, direction, mastered);
        if (pool.length === 0 && completedAt < 0) completedAt = attempts;
        const question = selectMasteryQuestion(map, direction, mastered, lastUnitKey, rng);
        if (!question) break;

        const key = unitKey(question);
        const poolSizeBefore = pool.length;
        if (poolSizeBefore > 1) {
          expect(key, "no immediate repeat").not.toBe(lastUnitKey);
          if (direction === "both" && lastUnitKey) {
            const lastCallout = lastUnitKey.split(":")[1];
            const alternativeCallout = pool.some(
              (unit) => unitKey(unit) !== lastUnitKey && unit.calloutId !== lastCallout,
            );
            if (alternativeCallout) expect(question.calloutId).not.toBe(lastCallout);
          }
        }

        attempts += 1;
        const shouldMiss = !wrongOnce.has(key) && attempts % 3 === 0;
        if (shouldMiss) {
          wrongOnce.add(key);
          mistakes += 1;
          expect(mastered.has(key)).toBe(false);
        } else {
          mastered.add(key);
        }
        lastUnitKey = key;
      }

      expect(completedAt, direction).toBeGreaterThan(0);
      expect(attempts, direction).toBeGreaterThanOrEqual(required.length + mistakes);
      expect(mistakes, direction).toBeGreaterThan(0);
      expect(mastered.size, direction).toBe(required.length);
      expect(required.every((unit) => mastered.has(unitKey(unit))), direction).toBe(true);
      expect(isMasteryComplete(map, direction, mastered), direction).toBe(true);
      expect(masteryProgress(map, direction, mastered).masteredCallouts).toBe(map.callouts.length);
    }
  });
});
