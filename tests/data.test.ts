import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { maps, getMapById } from "../src/data/maps";
import { zoneBounds } from "../src/domain/geometry";
import { normalizeAnswer } from "../src/domain/validation";

const EXPECTED_COUNTS: Record<string, number> = {
  ancient: 39,
  anubis: 48,
  cache: 53,
  dust2: 51,
  inferno: 67,
  mirage: 53,
  nuke: 41,
  overpass: 46,
  train: 54,
};
const ENRICHED_MAPS = new Set(["mirage", "inferno", "nuke", "ancient", "anubis", "dust2", "train", "cache", "overpass"]);

function pngSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path);
  expect(buffer.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

describe("map dataset", () => {
  it("loads all nine maps in alphabetical order and 452 callouts", () => {
    expect(maps.map((map) => map.id)).toEqual(Object.keys(EXPECTED_COUNTS));
    expect(maps.reduce((total, map) => total + map.callouts.length, 0)).toBe(452);
    for (const map of maps) {
      expect(map.callouts.length, map.id).toBe(EXPECTED_COUNTS[map.id]);
    }
  });

  it("has unique ids and names and valid rectangles or polygons", () => {
    for (const map of maps) {
      const ids = map.callouts.map((callout) => callout.id);
      const names = map.callouts.map((callout) => callout.name);
      expect(new Set(ids).size, map.id).toBe(ids.length);
      expect(new Set(names).size, map.id).toBe(names.length);
      for (const callout of map.callouts) {
        expect(callout.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        expect(callout.name.trim()).not.toBe("");
        expect(["rect", "polygon"]).toContain(callout.zone.kind);
        if (callout.zone.kind === "rect") {
          expect(callout.zone.w).toBeGreaterThan(0);
          expect(callout.zone.h).toBeGreaterThan(0);
        }
        if (callout.zone.kind === "polygon") {
          expect(callout.zone.points.length).toBeGreaterThanOrEqual(3);
          for (const point of callout.zone.points) {
            expect(Number.isFinite(point.x)).toBe(true);
            expect(Number.isFinite(point.y)).toBe(true);
          }
        }
        if (ENRICHED_MAPS.has(map.id)) {
          expect(callout.description?.fr.trim(), `${map.id}/${callout.name}`).toBeTruthy();
          expect(callout.description?.en.trim(), `${map.id}/${callout.name}`).toBeTruthy();
        }
      }
    }
  });

  it("keeps zones in or close to the map bounds", () => {
    for (const map of maps) {
      for (const callout of map.callouts) {
        const bounds = zoneBounds(callout.zone);
        expect(bounds.left, `${map.id}/${callout.name}`).toBeGreaterThanOrEqual(-1);
        expect(bounds.top, `${map.id}/${callout.name}`).toBeGreaterThanOrEqual(-1);
        expect(bounds.right, `${map.id}/${callout.name}`).toBeLessThanOrEqual(100.5);
        expect(bounds.bottom, `${map.id}/${callout.name}`).toBeLessThanOrEqual(100.5);
      }
    }
    const dust2 = getMapById("dust2")!;
    const backPlat = dust2.callouts.find((callout) => callout.name === "Back Plat")!;
    expect(backPlat.zone.kind).toBe("polygon");
  });

  it("has no alias that collides with another callout in the same map", () => {
    for (const map of maps) {
      const canonical = new Map(
        map.callouts.map((callout) => [normalizeAnswer(callout.name), callout.id]),
      );
      for (const callout of map.callouts) {
        const ownName = normalizeAnswer(callout.name);
        const seenAliases = new Set<string>();
        for (const alias of callout.aliases) {
          const normalized = normalizeAnswer(alias);
          expect(normalized, `${map.id}/${callout.name}`).not.toBe("");
          if (normalized === ownName) continue;
          expect(seenAliases.has(normalized), `${map.id}/${callout.name}/${alias}`).toBe(false);
          seenAliases.add(normalized);
          const owner = canonical.get(normalized);
          const shared =
            (map.id === "inferno" && callout.name === "Broken" && normalized === "pit") ||
            (map.id === "cache" && callout.name === "Rafters" && normalized === "heaven");
          if (owner && owner !== callout.id && !shared) {
            throw new Error(
              `Alias "${alias}" of ${map.id}/${callout.name} collides with callout ${owner}`,
            );
          }
        }
      }
    }
  });

  it("ships a local 1024 x 1024 PNG radar for every map", () => {
    for (const map of maps) {
      expect(map.radar.width).toBe(1024);
      expect(map.radar.height).toBe(1024);
      const path = join(process.cwd(), "public", map.radar.src.replace(/^\//, ""));
      expect(existsSync(path), path).toBe(true);
      expect(pngSize(path), path).toEqual({ width: 1024, height: 1024 });
    }
  });
});
