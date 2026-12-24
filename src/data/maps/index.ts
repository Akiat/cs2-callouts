import type { MapDef } from "../../domain/types";
import mirageMap from "./mirage";
import infernoMap from "./inferno";
import nukeMap from "./nuke";
import ancientMap from "./ancient";
import anubisMap from "./anubis";
import dust2Map from "./dust2";
import trainMap from "./train";
import cacheMap from "./cache";
import overpassMap from "./overpass";

export const maps: readonly MapDef[] = [
  mirageMap,
  infernoMap,
  nukeMap,
  ancientMap,
  anubisMap,
  dust2Map,
  trainMap,
  cacheMap,
  overpassMap,
];

export const DEFAULT_MAP_ID = maps[0].id;

export function radarUrl(map: MapDef): string {
  return `${import.meta.env.BASE_URL}${map.radar.src.replace(/^\//, "")}`;
}

export function getMapById(id: string | null | undefined): MapDef | undefined {
  return maps.find((map) => map.id === id);
}
