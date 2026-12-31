import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const expectedCounts = {
  mirage: 53,
  inferno: 67,
  nuke: 41,
  ancient: 39,
  anubis: 48,
  dust2: 51,
  train: 54,
  cache: 53,
  overpass: 46,
};
const enrichmentMaps = new Set(["mirage", "inferno", "nuke", "ancient", "anubis", "dust2", "train", "cache", "overpass"]);
const legacyIds = new Map([
  ["mirage:Firebox", "mirage-triple"],
  ["mirage:Ninja", "mirage-firebox"],
  ["mirage:Second Ninja", "mirage-ninja"],
  ["inferno:Broken", "inferno-cemetery"],
  ["cache:Hell", "cache-b-lower"],
  ["dust2:Outside Long", "dust2-outside"],
  ["dust2:Outside Tunnels", "dust2-tunnels"],
  ["cache:Rafters", "cache-heaven"],
  ["cache:Heaven", "cache-heaven-stairs"],
]);
// Broken is a sub-spot inside Pit, so both names are accepted when either is asked.
// Rafters is commonly called Heaven, so both names are accepted when either is asked.
const sharedCanonicalAliases = new Map([
  ["inferno:Broken", new Set(["pit"])],
  ["cache:Rafters", new Set(["heaven"])],
]);
const errors = [];
const files = readdirSync(join(root, "src/data/maps"))
  .filter((name) => name.endsWith(".ts") && name !== "index.ts")
  .sort();

function normalize(value) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function zonePoints(zone) {
  if (zone?.kind === "rect") {
    return [
      { x: zone.x - zone.w / 2, y: zone.y - zone.h / 2 },
      { x: zone.x + zone.w / 2, y: zone.y - zone.h / 2 },
      { x: zone.x + zone.w / 2, y: zone.y + zone.h / 2 },
      { x: zone.x - zone.w / 2, y: zone.y + zone.h / 2 },
    ];
  }
  if (zone?.kind === "polygon") return Array.isArray(zone.points) ? zone.points : [];
  if (zone?.kind === "multipolygon") return (zone.polygons ?? []).flat();
  return [];
}

function pointsBounds(points) {
  if (points.length === 0) return null;
  return {
    left: Math.min(...points.map((p) => p.x)),
    top: Math.min(...points.map((p) => p.y)),
    right: Math.max(...points.map((p) => p.x)),
    bottom: Math.max(...points.map((p) => p.y)),
  };
}

function pngSize(path) {
  const buffer = readFileSync(path);
  if (buffer.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

let totalCallouts = 0;
const mapsById = new Map();
for (const file of files) {
  const map = (await import(pathToFileURL(join(root, "src/data/maps", file)).href)).default;
  if (!(map.id in expectedCounts)) {
    errors.push(`Unexpected map file ${file} with id ${map.id}`);
    continue;
  }
  mapsById.set(map.id, map);
  if (map.callouts.length !== expectedCounts[map.id]) {
    errors.push(`${map.id}: expected ${expectedCounts[map.id]} callouts, got ${map.callouts.length}`);
  }
  totalCallouts += map.callouts.length;

  const ids = new Set();
  const names = new Set();
  const canonical = new Map(map.callouts.map((callout) => [normalize(callout.name), callout.id]));
  const aliasOwners = new Map();
  for (const callout of map.callouts) {
    if (ids.has(callout.id)) errors.push(`${map.id}: duplicate id ${callout.id}`);
    ids.add(callout.id);
    if (names.has(callout.name)) errors.push(`${map.id}: duplicate name ${callout.name}`);
    names.add(callout.name);
    const zone = callout.zone;
    if (zone?.kind !== "rect" && zone?.kind !== "polygon") {
      errors.push(`${map.id}/${callout.name}: unsupported or missing zone`);
      continue;
    }
    if (zone.kind === "rect") {
      if (!(zone.w > 0) || !(zone.h > 0)) {
        errors.push(`${map.id}/${callout.name}: non-positive zone size`);
      }
    } else {
      if (!Array.isArray(zone.points) || zone.points.length < 3) {
        errors.push(`${map.id}/${callout.name}: polygon needs at least 3 points`);
      }
      for (const point of zone.points ?? []) {
        if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
          errors.push(`${map.id}/${callout.name}: invalid polygon point`);
        }
      }
    }
    const bounds = pointsBounds(zonePoints(zone));
    if (!bounds) {
      errors.push(`${map.id}/${callout.name}: empty zone`);
      continue;
    }
    if (bounds.left < -1 || bounds.top < -1 || bounds.right > 100.5 || bounds.bottom > 100.5) {
      errors.push(`${map.id}/${callout.name}: zone outside map bounds ${JSON.stringify(bounds)}`);
    }
    const expectedId =
      legacyIds.get(`${map.id}:${callout.name}`) ??
      `${map.id}-${normalize(callout.name).replace(/\s+/g, "-")}`;
    if (callout.id !== expectedId) {
      errors.push(`${map.id}/${callout.name}: stable id does not match slug (${callout.id})`);
    }
    if (enrichmentMaps.has(map.id)) {
      const desc = callout.description;
      if (!desc || typeof desc !== "object" || typeof desc.fr !== "string" || typeof desc.en !== "string" || !desc.fr.trim() || !desc.en.trim()) {
        errors.push(`${map.id}/${callout.name}: missing bilingual description`);
      }
    }
    for (const alias of callout.aliases ?? []) {
      const normalized = normalize(alias);
      if (!normalized) errors.push(`${map.id}/${callout.name}: empty alias`);
      if (normalized === normalize(callout.name)) continue;
      const canonicalOwner = canonical.get(normalized);
      if (canonicalOwner && canonicalOwner !== callout.id) {
        const shared = sharedCanonicalAliases.get(`${map.id}:${callout.name}`)?.has(normalized);
        if (!shared) {
          errors.push(`${map.id}/${callout.name}: alias "${alias}" collides with canonical ${canonicalOwner}`);
        }
      }
      const aliasOwner = aliasOwners.get(normalized);
      if (aliasOwner && aliasOwner !== callout.id) {
        errors.push(`${map.id}/${callout.name}: alias "${alias}" already used by ${aliasOwner}`);
      }
      aliasOwners.set(normalized, callout.id);
    }
  }
  for (const callout of map.callouts) {
    for (const alias of callout.aliases) {
      const normalized = normalize(alias);
      if (!normalized) errors.push(`${map.id}/${callout.name}: empty alias`);
      if (normalized === normalize(callout.name)) continue;
      const owner = canonical.get(normalized);
      if (owner && owner !== callout.id) {
        const shared = sharedCanonicalAliases.get(`${map.id}:${callout.name}`)?.has(normalized);
        if (!shared) {
          errors.push(`${map.id}/${callout.name}: alias "${alias}" collides with ${owner}`);
        }
      }
    }
  }

  const radarPath = join(root, "public", map.radar.src.replace(/^\//, ""));
  if (!existsSync(radarPath)) {
    errors.push(`${map.id}: missing radar ${radarPath}`);
  } else {
    const size = pngSize(radarPath);
    if (!size || size.width !== 1024 || size.height !== 1024) {
      errors.push(`${map.id}: radar must be a 1024x1024 PNG, got ${JSON.stringify(size)}`);
    }
  }
}

const expectedTotal = Object.values(expectedCounts).reduce((sum, count) => sum + count, 0);
if (totalCallouts !== expectedTotal) errors.push(`Expected ${expectedTotal} callouts in total, got ${totalCallouts}`);
if (files.length !== 9) errors.push(`Expected 9 map files, got ${files.length}`);

const { REPERE_CALLOUTS, REPERE_FALLBACKS } = await import(pathToFileURL(join(root, "src/data/repere.ts")).href);
let repereTotal = 0;
let fallbackTotal = 0;
for (const [mapId, entries] of Object.entries(REPERE_CALLOUTS)) {
  const map = mapsById.get(mapId);
  if (!map) {
    errors.push(`FR PRO: unknown map ${mapId}`);
    continue;
  }
  const baseIds = new Set(map.callouts.map((callout) => callout.id));
  const ids = new Set();
  for (const entry of entries) {
    const label = `FR PRO: ${mapId}/${entry.id}`;
    repereTotal += 1;
    if (ids.has(entry.id)) errors.push(`${label}: duplicate id`);
    ids.add(entry.id);
    if (!normalize(entry.name)) errors.push(`${label}: empty name`);
    if ((entry.aliases ?? []).some((alias) => !normalize(alias))) errors.push(`${label}: empty alias`);
    if (!baseIds.has(entry.id)) {
      if (!entry.id.startsWith(`${mapId}-fr-`)) errors.push(`${label}: unknown base callout`);
      if (!entry.zone) errors.push(`${label}: missing zone`);
    }
    if (!entry.zone) continue;
    const bounds = pointsBounds(zonePoints(entry.zone));
    if (!bounds || !(bounds.right > bounds.left) || !(bounds.bottom > bounds.top)) {
      errors.push(`${label}: empty zone`);
    } else if (bounds.left < 0 || bounds.top < 0 || bounds.right > 100 || bounds.bottom > 100) {
      errors.push(`${label}: zone outside map bounds ${JSON.stringify(bounds)}`);
    }
  }
  for (const { id } of REPERE_FALLBACKS[mapId] ?? []) {
    fallbackTotal += 1;
    if (!baseIds.has(id)) errors.push(`FR PRO: ${id}: unknown fallback callout`);
    if (ids.has(id)) errors.push(`FR PRO: ${id}: fallback already has a French callout`);
  }
}

if (errors.length > 0) {
  console.error(`Data verification failed (${errors.length}):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log(`Data OK: ${files.length} maps, ${totalCallouts} callouts, ${files.length} local radars.`);
console.log("Polygons, aliases and bilingual descriptions verified.");
console.log(`FR PRO list verified: ${repereTotal} French callouts, ${fallbackTotal} default ones kept.`);
