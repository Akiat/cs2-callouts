import { describe, expect, it } from "vitest";
import { getMapById } from "../src/data/maps";
import { applyRepereMode, FRENCH_SPELLINGS, REPERE_CALLOUTS } from "../src/data/repere";
import { findCalloutsAtPoint } from "../src/domain/geometry";
import { normalizeAnswer, validateTextAnswer } from "../src/domain/validation";

function calloutAt(mapId: string, x: number, y: number): string | undefined {
  return findCalloutsAtPoint(applyRepereMode(getMapById(mapId)!, true), { x, y })[0]?.name;
}

describe("FR PRO callouts", () => {
  it.each([
    ["dust2", 60, 40, "CORNICHE"],
    ["dust2", 64, 30, "CORNICHE"],
    ["dust2", 52, 50, "CORNICHE"],
    ["dust2", 80, 65, "VODK"],
    ["dust2", 28, 12.5, "LUCARNE"],
    ["dust2", 28.7, 19, "FACADE"],
    ["dust2", 16.5, 19.5, "MAAREK"],
    ["anubis", 39.5, 52.5, "NINJA"],
    ["anubis", 46.5, 59.5, "GRAVITI"],
    ["cache", 20, 74, "CT"],
    ["inferno", 57, 70, "MARÉE BASSE"],
    ["inferno", 94, 83, "BAC À SABLE"],
    ["inferno", 65.5, 91, "APPART"],
    ["mirage", 55, 40, "CORNICHE"],
    ["mirage", 36.5, 41, "ROPZ"],
    ["mirage", 58, 81, "GET_RIGHT"],
    ["mirage", 52.6, 81.8, "NINJA"],
    ["mirage", 90.5, 54, "GRILLAGE"],
    ["nuke", 10.5, 32, "TOXIC"],
    ["nuke", 71.9, 67.8, "DEVICE"],
  ])("%s at (%d, %d) is %s", (mapId, x, y, name) => {
    expect(calloutAt(mapId, x, y)).toBe(name);
  });

  it("keeps a default callout only where no French one names the area", () => {
    const names = applyRepereMode(getMapById("dust2")!, true).callouts.map((c) => c.name);
    expect(names).toContain("B Doors");
    expect(names).not.toContain("Fence");
  });

  it("prefers the French callout where a smaller default zone overlaps it", () => {
    expect(calloutAt("nuke", 58.5, 58.6)).toBe("JAUNE");
    expect(calloutAt("nuke", 55, 57)).toBe("Bridge");
  });

  it("does not reuse a French name for an unrelated default area", () => {
    const callouts = applyRepereMode(getMapById("anubis")!, true).callouts;
    expect(callouts.find((c) => c.name === "PLATEAU")?.id).toBe("anubis-upper-long");
    expect(callouts.find((c) => c.id === "anubis-a-plat")?.aliases).not.toContain("Plateau");
  });

  it.each([
    ["dust2", "VODK", "vodka"],
    ["nuke", "GET_RIGHT", "gtr"],
    ["nuke", "MAJ3R", "major"],
    ["mirage", "UZZZIII", "uzi"],
  ])("%s: %s can be typed %s", (mapId, name, typed) => {
    const { callouts } = applyRepereMode(getMapById(mapId)!, true);
    const target = callouts.find((c) => c.name === name)!;
    expect(validateTextAnswer(target, typed, callouts).correct).toBe(true);
    expect(target.aliases.map(normalizeAnswer)).not.toContain(typed);
  });

  it("never accepts a spelling that names another callout of the same map", () => {
    const clashes = Object.keys(REPERE_CALLOUTS).flatMap((mapId) => {
      const { callouts } = applyRepereMode(getMapById(mapId)!, true);
      const names = (c: (typeof callouts)[number]) => [c.name, ...c.aliases].map(normalizeAnswer);
      return callouts.flatMap((c) =>
        (c.spellings ?? []).flatMap((spelling) =>
          callouts
            .filter((other) => !names(other).some((name) => names(c).includes(name)))
            .filter((other) => [...names(other), ...(other.spellings ?? []).map(normalizeAnswer)].includes(normalizeAnswer(spelling)))
            .map((other) => `${mapId}: ${spelling} (${c.name} / ${other.name})`),
        ),
      );
    });
    expect(clashes).toEqual([]);
  });

  it("only lists spellings for names in use", () => {
    const used = new Set(
      Object.values(REPERE_CALLOUTS).flatMap((entries) => entries.flatMap((e) => [e.name, ...(e.aliases ?? [])])),
    );
    const unused = Object.keys(FRENCH_SPELLINGS).filter((name) => !used.has(name) && !name.startsWith("BP "));
    expect(unused).toEqual([]);
  });

  it("keeps the default list for maps without FR PRO callouts", () => {
    const ancient = getMapById("ancient")!;
    expect(applyRepereMode(ancient, true)).toBe(ancient);
  });
});
