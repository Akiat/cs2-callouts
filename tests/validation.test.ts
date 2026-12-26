import { describe, expect, it } from "vitest";
import { normalizeAnswer, validateTextAnswer } from "../src/domain/validation";
import type { Callout } from "../src/domain/types";
import { getMapById } from "../src/data/maps";

function callout(name: string, aliases: string[] = []): Callout {
  return {
    id: `test-${name}`,
    name,
    aliases,
    zone: { kind: "rect", x: 50, y: 50, w: 10, h: 10 },
  };
}

describe("answer normalization", () => {
  it("ignores case, surrounding whitespace and repeated spaces", () => {
    expect(normalizeAnswer("   t   Spawn  ")).toBe("t spawn");
    expect(normalizeAnswer("CT")).toBe("ct");
  });

  it("normalizes punctuation, accents and ampersands", () => {
    expect(normalizeAnswer("T-Spawn")).toBe("t spawn");
    expect(normalizeAnswer("Oil / Orange")).toBe("oil orange");
    expect(normalizeAnswer("Café")).toBe("cafe");
    expect(normalizeAnswer("B & C")).toBe("b and c");
    expect(normalizeAnswer("...")).toBe("");
  });
});

describe("text answer validation", () => {
  it("accepts the canonical name in any casing or spacing", () => {
    const target = callout("B-Site");
    expect(validateTextAnswer(target, "b site")).toEqual({ correct: true });
    expect(validateTextAnswer(target, "  B--SITE ")).toEqual({ correct: true });
  });

  it("accepts curated aliases and reports which alias matched", () => {
    const target = callout("Squeeky", ["Squeaky", "Squeaky Door"]);
    expect(validateTextAnswer(target, "squeaky")).toEqual({
      correct: true,
      matchedAlias: "Squeaky",
    });
    expect(validateTextAnswer(target, "Squeaky   Door")).toEqual({
      correct: true,
      matchedAlias: "Squeaky Door",
    });
  });

  it("rejects wrong names, substrings and empty input", () => {
    const target = callout("B", ["B Site"]);
    expect(validateTextAnswer(target, "B Default").correct).toBe(false);
    expect(validateTextAnswer(target, "B Site Default").correct).toBe(false);
    expect(validateTextAnswer(target, "").correct).toBe(false);
    expect(validateTextAnswer(target, "   ").correct).toBe(false);
  });

  it("accepts aliases from the real dataset", () => {
    const nuke = getMapById("nuke")!;
    const squeaky = nuke.callouts.find((callout) => callout.name === "Squeaky")!;
    expect(validateTextAnswer(squeaky, "Squeaky Door").correct).toBe(true);

    const train = getMapById("train")!;
    const mixed = train.callouts.find((callout) => callout.name === "Showers/Control")!;
    expect(validateTextAnswer(mixed, "showers").correct).toBe(true);
    expect(validateTextAnswer(mixed, "Control").correct).toBe(true);
    expect(validateTextAnswer(mixed, "Showers Control").correct).toBe(true);
  });

  it("accepts the shared Pit alias on Inferno Broken", () => {
    const inferno = getMapById("inferno")!;
    const broken = inferno.callouts.find((callout) => callout.name === "Broken")!;
    expect(validateTextAnswer(broken, "pit").correct).toBe(true);
    expect(validateTextAnswer(broken, "cemetery").correct).toBe(true);

    const pit = inferno.callouts.find((callout) => callout.name === "Pit")!;
    expect(validateTextAnswer(pit, "pit").correct).toBe(true);
  });

  it("accepts Heaven as an alias for Cache Rafters while keeping Heaven its own callout", () => {
    const cache = getMapById("cache")!;
    const rafters = cache.callouts.find((callout) => callout.name === "Rafters")!;
    expect(validateTextAnswer(rafters, "heaven").correct).toBe(true);
    expect(validateTextAnswer(rafters, "rafters").correct).toBe(true);

    const heaven = cache.callouts.find((callout) => callout.name === "Heaven")!;
    expect(validateTextAnswer(heaven, "heaven").correct).toBe(true);
    expect(validateTextAnswer(heaven, "rafters").correct).toBe(false);
  });
});

describe("tolerant answer matching", () => {
  it("ignores missing spaces and apostrophes in compound names", () => {
    const mirage = getMapById("mirage")!;
    const catwalk = mirage.callouts.find((callout) => callout.name === "Catwalk")!;
    expect(validateTextAnswer(catwalk, "cat walk").correct).toBe(true);

    const cache = getMapById("cache")!;
    const sandbags = cache.callouts.find((callout) => callout.name === "Sandbags")!;
    expect(validateTextAnswer(sandbags, "sand bags").correct).toBe(true);

    const ancient = getMapById("ancient")!;
    const snipersNest = ancient.callouts.find((callout) => callout.name === "Snipers Nest")!;
    expect(validateTextAnswer(snipersNest, "sniper's nest").correct).toBe(true);
  });

  it("tolerates singular and plural forms", () => {
    const mirage = getMapById("mirage")!;
    const stairs = mirage.callouts.find((callout) => callout.name === "Stairs")!;
    expect(validateTextAnswer(stairs, "stair").correct).toBe(true);
    expect(validateTextAnswer(stairs, "stairs").correct).toBe(true);

    const train = getMapById("train")!;
    const ebox = train.callouts.find((callout) => callout.name === "Ebox")!;
    expect(validateTextAnswer(ebox, "E Box").correct).toBe(true);
  });

  it("tolerates a small typo without accepting another real callout", () => {
    const mirage = getMapById("mirage")!;
    const catwalk = mirage.callouts.find((callout) => callout.name === "Catwalk")!;
    expect(validateTextAnswer(catwalk, "catwak", mirage.callouts).correct).toBe(true);

    const dust2 = getMapById("dust2")!;
    const close = dust2.callouts.find((callout) => callout.name === "Close")!;
    const closet = dust2.callouts.find((callout) => callout.name === "B Closet")!;
    expect(validateTextAnswer(close, "closet", dust2.callouts).correct).toBe(false);
    expect(validateTextAnswer(closet, "closet", dust2.callouts).correct).toBe(true);

    const overpass = getMapById("overpass")!;
    const van = overpass.callouts.find((callout) => callout.name === "Van")!;
    expect(validateTextAnswer(van, "tracks", overpass.callouts).correct).toBe(false);
  });
});
