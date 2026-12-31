import type { Callout, MapDef, Point, Zone } from "./types";

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

function pointOnSegment(point: Point, a: Point, b: Point): boolean {
  const cross = (point.y - a.y) * (b.x - a.x) - (point.x - a.x) * (b.y - a.y);
  if (Math.abs(cross) > 1e-9) return false;
  const dot = (point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y);
  if (dot < 0) return false;
  const squaredLength = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  return dot <= squaredLength;
}

export function pointInRect(zone: Extract<Zone, { kind: "rect" }>, point: Point): boolean {
  return (
    Math.abs(point.x - zone.x) <= zone.w / 2 &&
    Math.abs(point.y - zone.y) <= zone.h / 2
  );
}

export function pointInPolygon(point: Point, polygon: readonly Point[]): boolean {
  if (polygon.length < 3) return false;

  for (let index = 0; index < polygon.length; index++) {
    const current = polygon[index];
    const next = polygon[(index + 1) % polygon.length];
    if (pointOnSegment(point, current, next)) return true;
  }

  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    const crosses =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

export function pointInZone(zone: Zone, point: Point): boolean {
  if (zone.kind === "rect") return pointInRect(zone, point);
  if (zone.kind === "polygon") return pointInPolygon(point, zone.points);
  return zone.polygons.some((polygon) => pointInPolygon(point, polygon));
}

export function zonePolygons(zone: Zone): readonly (readonly Point[])[] {
  if (zone.kind === "rect") {
    const left = zone.x - zone.w / 2;
    const right = zone.x + zone.w / 2;
    const top = zone.y - zone.h / 2;
    const bottom = zone.y + zone.h / 2;
    return [
      [
        { x: left, y: top },
        { x: right, y: top },
        { x: right, y: bottom },
        { x: left, y: bottom },
      ],
    ];
  }
  if (zone.kind === "polygon") return [zone.points];
  return zone.polygons;
}

export function zoneBounds(zone: Zone): Bounds {
  const points = zonePolygons(zone).flat();
  if (points.length === 0) {
    return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, centerX: 0, centerY: 0 };
  }
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const point of points) {
    left = Math.min(left, point.x);
    top = Math.min(top, point.y);
    right = Math.max(right, point.x);
    bottom = Math.max(bottom, point.y);
  }
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
    centerX: (left + right) / 2,
    centerY: (top + bottom) / 2,
  };
}

export function zoneCenter(zone: Zone): Point {
  const bounds = zoneBounds(zone);
  return { x: bounds.centerX, y: bounds.centerY };
}

function polygonArea(points: readonly Point[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let index = 0; index < points.length; index++) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    sum += current.x * next.y - next.x * current.y;
  }
  return Math.abs(sum) / 2;
}

export function zoneArea(zone: Zone): number {
  if (zone.kind === "rect") return zone.w * zone.h;
  if (zone.kind === "polygon") return polygonArea(zone.points);
  return zone.polygons.reduce((total, polygon) => total + polygonArea(polygon), 0);
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function findCalloutsAtPoint(map: MapDef, point: Point): Callout[] {
  return map.callouts
    .filter((callout) => pointInZone(callout.zone, point))
    .sort(
      (a, b) =>
        Number(a.fallback ?? false) - Number(b.fallback ?? false) ||
        zoneArea(a.zone) - zoneArea(b.zone) ||
        distance(zoneCenter(a.zone), point) - distance(zoneCenter(b.zone), point),
    );
}

export function findCalloutAtPoint(map: MapDef, point: Point): Callout | null {
  return findCalloutsAtPoint(map, point)[0] ?? null;
}

export function isInsideMap(point: Point): boolean {
  return point.x >= 0 && point.x <= 100 && point.y >= 0 && point.y <= 100;
}
