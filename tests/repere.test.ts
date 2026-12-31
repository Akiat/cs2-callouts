import { describe, expect, it } from "vitest";
import { getMapById } from "../src/data/maps";
import { applyRepereMode } from "../src/data/repere";
import { findCalloutsAtPoint } from "../src/domain/geometry";

function calloutAt(mapId: string, x: number, y: number): string | undefined {
  return findCalloutsAtPoint(applyRepereMode(getMapById(mapId)!, true), { x, y })[0]?.name;
}

describe("FR PRO callouts", () => {
  it.each([
    ["dust2", 60, 40, "CORNICHE"],
    ["dust2", 80, 65, "NBK"],
    ["dust2", 16.5, 19.5, "DJOKO"],
    ["anubis", 39.5, 52.5, "NINJA"],
    ["anubis", 46.5, 59.5, "GRAVITI"],
    ["cache", 20, 74, "CT"],
    ["inferno", 57, 70, "MARÉE BASSE"],
    ["inferno", 94, 83, "BAC"],
    ["mirage", 36.5, 41, "ROPZ"],
    ["mirage", 90.5, 54, "GRILLAGE"],
    ["nuke", 10.5, 32, "PETITE"],
    ["nuke", 71.9, 67.8, "DEVICE"],
  ])("%s at (%d, %d) is %s", (mapId, x, y, name) => {
    expect(calloutAt(mapId, x, y)).toBe(name);
  });

  it("keeps a default callout only where no French one names the area", () => {
    const names = applyRepereMode(getMapById("dust2")!, true).callouts.map((c) => c.name);
    expect(names).toContain("Mid Doors");
    expect(names).not.toContain("Fence");
  });

  it("prefers the French callout where a smaller default zone overlaps it", () => {
    expect(calloutAt("dust2", 51.5, 54)).toBe("CATWALK");
    expect(calloutAt("dust2", 49.5, 54)).toBe("Palm");
  });

  it("does not reuse a French name for an unrelated default area", () => {
    const callouts = applyRepereMode(getMapById("mirage")!, true).callouts;
    expect(callouts.find((c) => c.id === "mirage-b")?.name).toBe("B Site");
  });

  it("keeps the default list for maps without FR PRO callouts", () => {
    const train = getMapById("train")!;
    expect(applyRepereMode(train, true)).toBe(train);
  });
});
