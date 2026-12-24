import { describe, expect, it } from "vitest";
import {
  findCalloutAtPoint,
  findCalloutsAtPoint,
  pointInPolygon,
  pointInZone,
  zoneBounds,
  zoneCenter,
} from "../src/domain/geometry";
import type { MultiPolygonZone, PolygonZone, RectZone } from "../src/domain/types";
import { getMapById } from "../src/data/maps";

const rect: RectZone = { kind: "rect", x: 50, y: 50, w: 10, h: 6 };
const polygon: PolygonZone = {
  kind: "polygon",
  points: [
    { x: 10, y: 10 },
    { x: 40, y: 10 },
    { x: 40, y: 30 },
    { x: 25, y: 30 },
    { x: 25, y: 60 },
    { x: 10, y: 60 },
  ],
};

describe("zone geometry", () => {
  it("accepts points inside a rectangle and on its edges", () => {
    expect(pointInZone(rect, { x: 50, y: 50 })).toBe(true);
    expect(pointInZone(rect, { x: 45, y: 47 })).toBe(true);
    expect(pointInZone(rect, { x: 55, y: 53 })).toBe(true);
    expect(pointInZone(rect, { x: 55.01, y: 50 })).toBe(false);
    expect(pointInZone(rect, { x: 50, y: 53.01 })).toBe(false);
  });

  it("handles concave polygons and polygon boundaries", () => {
    expect(pointInPolygon({ x: 20, y: 20 }, polygon.points)).toBe(true);
    expect(pointInPolygon({ x: 35, y: 20 }, polygon.points)).toBe(true);
    expect(pointInPolygon({ x: 35, y: 45 }, polygon.points)).toBe(false);
    expect(pointInPolygon({ x: 20, y: 45 }, polygon.points)).toBe(true);
    expect(pointInPolygon({ x: 25, y: 30 }, polygon.points)).toBe(true);
    expect(pointInPolygon({ x: 25.01, y: 40 }, polygon.points)).toBe(false);
  });

  it("supports multi-polygon zones and computes their bounds", () => {
    const multi: MultiPolygonZone = {
      kind: "multipolygon",
      polygons: [
        [
          { x: 10, y: 10 },
          { x: 20, y: 10 },
          { x: 20, y: 20 },
          { x: 10, y: 20 },
        ],
        [
          { x: 70, y: 60 },
          { x: 90, y: 60 },
          { x: 90, y: 80 },
          { x: 70, y: 80 },
        ],
      ],
    };
    expect(pointInZone(multi, { x: 15, y: 15 })).toBe(true);
    expect(pointInZone(multi, { x: 80, y: 70 })).toBe(true);
    expect(pointInZone(multi, { x: 50, y: 50 })).toBe(false);
    expect(zoneBounds(multi)).toMatchObject({
      left: 10,
      top: 10,
      right: 90,
      bottom: 80,
      centerX: 50,
      centerY: 45,
    });
    expect(zoneCenter(multi)).toEqual({ x: 50, y: 45 });
  });
});

describe("zone lookup on real maps", () => {
  it("returns the callout whose rectangle contains a point", () => {
    const mirage = getMapById("mirage")!;
    expect(findCalloutAtPoint(mirage, { x: 53, y: 63 })?.name).toBe("Stairs");
    expect(findCalloutAtPoint(mirage, { x: 2, y: 98 })).toBeNull();
  });

  it("prioritizes the smallest zone when overlapping zones contain the point", () => {
    const anubis = getMapById("anubis")!;
    expect(findCalloutAtPoint(anubis, { x: 30, y: 51 })?.name).toBe("B Default");
    const all = findCalloutsAtPoint(anubis, { x: 48.22, y: 57.57 }).map((callout) => callout.name);
    expect(all.slice(0, 2)).toEqual(["Bridge", "Water"]);
  });

  it("keeps the target-only click rule for overlapping zones", () => {
    const mirage = getMapById("mirage")!;
    const ninja = mirage.callouts.find((callout) => callout.name === "Ninja")!;
    const site = mirage.callouts.find((callout) => callout.name === "A")!;
    const point = zoneCenter(ninja.zone);
    expect(pointInZone(ninja.zone, point)).toBe(true);
    expect(pointInZone(site.zone, point)).toBe(true);
    expect(findCalloutAtPoint(mirage, point)?.name).toBe("Ninja");
  });
});
