import { describe, expect, it } from "vitest";
import {
  CLASSIC_ROUND_SIZE,
  REVERSE_ROUND_SIZE,
  generateFixedRound,
  type Rng,
} from "../src/domain/rounds";
import { maps, getMapById } from "../src/data/maps";

function seeded(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

describe("fixed round generation", () => {
  it("builds a classic round of 10 unique callouts", () => {
    const mirage = getMapById("mirage")!;
    const round = generateFixedRound(mirage, "callout-to-zone", CLASSIC_ROUND_SIZE, seeded(1));
    expect(round).toHaveLength(10);
    expect(new Set(round.map((question) => question.calloutId)).size).toBe(10);
    expect(round.every((question) => question.direction === "callout-to-zone")).toBe(true);
    const ids = new Set(mirage.callouts.map((callout) => callout.id));
    expect(round.every((question) => ids.has(question.calloutId))).toBe(true);
  });

  it("builds 40 reverse questions for every map without consecutive duplicates", () => {
    for (const map of maps) {
      const round = generateFixedRound(
        map,
        "zone-to-callout",
        REVERSE_ROUND_SIZE,
        seeded(42),
      );
      expect(round, map.id).toHaveLength(40);
      expect(round.every((question) => question.direction === "zone-to-callout")).toBe(true);
      const ids = new Set(map.callouts.map((callout) => callout.id));
      expect(round.every((question) => ids.has(question.calloutId)), map.id).toBe(true);
      for (let index = 1; index < round.length; index++) {
        expect(round[index].calloutId, `${map.id} index ${index}`).not.toBe(
          round[index - 1].calloutId,
        );
      }
    }
  });

  it("covers every callout when the 40-question round cycles through a smaller map", () => {
    for (const map of maps.filter((entry) => entry.callouts.length < REVERSE_ROUND_SIZE)) {
      const round = generateFixedRound(map, "zone-to-callout", REVERSE_ROUND_SIZE, seeded(7));
      const seen = new Set(round.map((question) => question.calloutId));
      expect(seen.size, map.id).toBe(map.callouts.length);
    }
  });

  it("keeps all 40 questions unique when the map has at least 40 callouts", () => {
    const inferno = getMapById("inferno")!;
    const round = generateFixedRound(inferno, "zone-to-callout", 40, seeded(9));
    expect(new Set(round.map((question) => question.calloutId)).size).toBe(40);
  });

  it("is deterministic for a fixed random source and handles empty sizes", () => {
    const nuke = getMapById("nuke")!;
    const first = generateFixedRound(nuke, "callout-to-zone", 10, seeded(123));
    const second = generateFixedRound(nuke, "callout-to-zone", 10, seeded(123));
    expect(first).toEqual(second);
    expect(generateFixedRound(nuke, "callout-to-zone", 0)).toEqual([]);
  });
});
