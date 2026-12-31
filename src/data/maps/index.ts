import type { MapDef } from "../../domain/types";
import ancientMap from "./ancient";
import anubisMap from "./anubis";
import cacheMap from "./cache";
import dust2Map from "./dust2";
import infernoMap from "./inferno";
import mirageMap from "./mirage";
import nukeMap from "./nuke";
import overpassMap from "./overpass";
import trainMap from "./train";

export const maps: readonly MapDef[] = [
  ancientMap,
  anubisMap,
  cacheMap,
  dust2Map,
  infernoMap,
  mirageMap,
  nukeMap,
  overpassMap,
  trainMap,
];

export const DEFAULT_MAP_ID = mirageMap.id;

export function radarUrl(map: MapDef): string {
  return `${import.meta.env.BASE_URL}${map.radar.src.replace(/^\//, "")}`;
}

export function getMapById(id: string | null | undefined): MapDef | undefined {
  return maps.find((map) => map.id === id);
}
