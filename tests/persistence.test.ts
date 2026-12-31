import { describe, expect, it } from "vitest";
import {
  STORAGE_KEY,
  createDefaultState,
  createEmptyMasterySnapshot,
  emptyLifetime,
  emptyMapRecords,
  emptyModeRecord,
  getLifetime,
  getMapRecords,
  loadState,
  parseState,
  recordMasteryCompletion,
  recordSessionResult,
  saveState,
  type PersistedState,
  type StorageLike,
} from "../src/domain/persistence";
import { createStats } from "../src/domain/scoring";

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

const throwingStorage: StorageLike = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

function sampleState(): PersistedState {
  const snapshot = createEmptyMasterySnapshot("cache", {
    calloutId: "cache-mid",
    direction: "zone-to-callout",
  });
  return {
    version: 1,
    settings: { lastMapId: "cache", lastMode: "mastery", lastDirection: "both", masteryOrder: "sequential", autoAdvance: true, repere: true, classicCount: 10, reverseCount: 40, language: "fr", theme: "dark", mapBoard: "dark" },
    lifetime: {
      mirage: {
        masteredEver: {
          "callout-to-zone": ["mirage-a", "mirage-b"],
          "zone-to-callout": ["mirage-a"],
        },
      },
    },
    records: {
      mirage: {
        classic: { completions: 2, bestScore: 8, bestAccuracy: 0.8, bestTimeMs: 42_000 },
        reverse: { completions: 1, bestScore: 9, bestAccuracy: 0.9, bestTimeMs: 55_000 },
        mastery: { completions: 2, bestScore: 12, bestAccuracy: 0.95, bestTimeMs: 95_000 },
      },
    },
    activeMastery: {
      ...snapshot,
      masteredKeys: ["callout-to-zone:cache-mid"],
      lastUnitKey: "callout-to-zone:cache-mid",
      stats: { ...createStats(), attempts: 3, correct: 2, mistakes: 1, score: 2, elapsedMs: 12_000 },
      phase: "feedback",
      lastEvaluation: {
        question: { calloutId: "cache-mid", direction: "zone-to-callout" },
        answer: { kind: "text", text: "mid" },
        correct: true,
        pointsAwarded: 1,
      },
    },
  };
}

describe("settings and snapshot persistence", () => {
  it("round-trips settings, lifetime mastery, records and an active feedback snapshot", () => {
    const storage = memoryStorage();
    const state = sampleState();
    expect(saveState(state, storage)).toBe(true);
    expect(storage.data.has(STORAGE_KEY)).toBe(true);
    expect(loadState(storage)).toEqual(state);
  });

  it("saves and restores a point answer in the active snapshot", () => {
    const state = sampleState();
    state.activeMastery!.lastEvaluation = {
      question: { calloutId: "cache-mid", direction: "callout-to-zone" },
      answer: { kind: "point", point: { x: 40, y: 55 } },
      correct: true,
      pointsAwarded: 1,
    };
    const restored = parseState(JSON.stringify(state));
    expect(restored?.activeMastery?.lastEvaluation?.answer).toEqual({
      kind: "point",
      point: { x: 40, y: 55 },
    });
  });

  it("migrates legacy lifetime summaries and strips streak fields from saved snapshots", () => {
    const legacy = {
      version: 1,
      settings: {
        lastMapId: "cache",
        lastMode: "mastery",
        lastDirection: "callout-to-zone",
        classicCount: 10,
        reverseCount: 40,
        language: "fr",
      },
      lifetime: {
        cache: {
          masteryCompletions: 2,
          bestAccuracy: 0.95,
          bestTimeMs: 95_000,
          bestStreak: 12,
          masteredEver: {
            "callout-to-zone": ["cache-a", "cache-b"],
            "zone-to-callout": ["cache-a"],
          },
        },
      },
      activeMastery: {
        mapId: "cache",
        direction: "callout-to-zone",
        masteredKeys: [],
        lastUnitKey: null,
        stats: { attempts: 3, correct: 2, mistakes: 1, score: 2, streak: 1, bestStreak: 2, elapsedMs: 12_000 },
        currentQuestion: { calloutId: "cache-mid", direction: "zone-to-callout" },
        phase: "question",
        lastEvaluation: null,
      },
    };
    const loaded = parseState(JSON.stringify(legacy));
    expect(loaded?.lifetime.cache).toEqual({
      masteredEver: {
        "callout-to-zone": ["cache-a", "cache-b"],
        "zone-to-callout": ["cache-a"],
      },
    });
    expect(loaded?.records.cache).toEqual({
      classic: emptyModeRecord(),
      reverse: emptyModeRecord(),
      mastery: { completions: 2, bestScore: null, bestAccuracy: 0.95, bestTimeMs: 95_000 },
    });
    expect(loaded?.settings.theme).toBe("light");
    expect(loaded?.settings.mapBoard).toBe("light");
    expect(loaded?.settings.lastDirection).toBe("both");
    expect(loaded?.settings.masteryOrder).toBe("mixed");
    expect(loaded?.settings.autoAdvance).toBe(false);
    expect(loaded?.settings.repere).toBe(false);
    expect(loaded?.activeMastery?.direction).toBe("both");
    expect(loaded?.activeMastery?.stats).toEqual({
      attempts: 3,
      correct: 2,
      mistakes: 1,
      score: 2,
      elapsedMs: 12_000,
    });
  });

  it("defaults to English and falls back to defaults for missing, corrupt, outdated or malformed data", () => {
    const defaults = createDefaultState();
    expect(defaults.settings.language).toBe("en");
    expect(defaults.settings.autoAdvance).toBe(false);
    expect(defaults.settings.repere).toBe(false);
    expect(defaults.records).toEqual({});
    expect(loadState(memoryStorage())).toEqual(defaults);
    expect(loadState(memoryStorage({ [STORAGE_KEY]: "{oops" }))).toEqual(defaults);
    expect(loadState(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version: 99 }) }))).toEqual(defaults);
    expect(loadState(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version: 1, settings: {}, lifetime: {} }) }))).toEqual(defaults);

    const malformed = sampleState() as unknown as Record<string, unknown>;
    (malformed.settings as Record<string, unknown>).lastMode = "unknown";
    expect(parseState(JSON.stringify(malformed))).toBeNull();

    const badSnapshot = sampleState() as unknown as Record<string, unknown>;
    (badSnapshot.activeMastery as Record<string, unknown>).phase = "done";
    expect(parseState(JSON.stringify(badSnapshot))).toBeNull();

    const badRecords = sampleState() as unknown as Record<string, unknown>;
    (badRecords.records as Record<string, unknown>).mirage = { classic: "broken" };
    expect(parseState(JSON.stringify(badRecords))).toBeNull();
  });

  it("never throws when storage access is blocked", () => {
    expect(loadState(throwingStorage)).toEqual(createDefaultState());
    expect(saveState(sampleState(), throwingStorage)).toBe(false);
  });
});

describe("records and mastery summaries", () => {
  it("returns empty lifetime and records for a map that has never been completed", () => {
    const state = createDefaultState();
    expect(getLifetime(state, "nuke")).toEqual(emptyLifetime());
    expect(getMapRecords(state, "nuke")).toEqual(emptyMapRecords());
  });

  it("tracks best score, accuracy and time per map and per mode", () => {
    const first = recordSessionResult(createDefaultState(), "nuke", "classic", {
      ...createStats(),
      attempts: 10,
      correct: 7,
      mistakes: 3,
      score: 7,
      elapsedMs: 52_000,
    });
    expect(first.records.nuke.classic).toEqual({
      completions: 1,
      bestScore: 7,
      bestAccuracy: 0.7,
      bestTimeMs: 52_000,
    });

    const second = recordSessionResult(first, "nuke", "classic", {
      ...createStats(),
      attempts: 10,
      correct: 9,
      mistakes: 1,
      score: 9,
      elapsedMs: 48_000,
    });
    expect(second.records.nuke.classic).toEqual({
      completions: 2,
      bestScore: 9,
      bestAccuracy: 0.9,
      bestTimeMs: 48_000,
    });

    const third = recordSessionResult(second, "nuke", "classic", {
      ...createStats(),
      attempts: 10,
      correct: 4,
      mistakes: 6,
      score: 4,
      elapsedMs: 70_000,
    });
    expect(third.records.nuke.classic).toEqual({
      completions: 3,
      bestScore: 9,
      bestAccuracy: 0.9,
      bestTimeMs: 48_000,
    });
    expect(third.records.nuke.reverse).toEqual(emptyModeRecord());

    const other = recordSessionResult(third, "mirage", "reverse", {
      ...createStats(),
      attempts: 5,
      correct: 5,
      score: 5,
      elapsedMs: 30_000,
    });
    expect(other.records.mirage.reverse.completions).toBe(1);
    expect(other.records.nuke.classic.completions).toBe(3);
  });

  it("records a mastery completion, updates records and clears the active session", () => {
    const state = sampleState();
    const after = recordMasteryCompletion(state, {
      mapId: "cache",
      masteredKeys: [
        "callout-to-zone:cache-mid",
        "zone-to-callout:cache-mid",
        "callout-to-zone:cache-a",
      ],
      stats: {
        ...createStats(),
        attempts: 10,
        correct: 8,
        mistakes: 2,
        score: 8,
        elapsedMs: 80_000,
      },
    });
    expect(after.activeMastery).toBeNull();
    expect(after.lifetime.cache).toEqual({
      masteredEver: {
        "callout-to-zone": ["cache-a", "cache-mid"],
        "zone-to-callout": ["cache-mid"],
      },
    });
    expect(after.records.cache.mastery).toEqual({
      completions: 1,
      bestScore: 8,
      bestAccuracy: 0.8,
      bestTimeMs: 80_000,
    });
    expect(after.records.cache.classic).toEqual(emptyModeRecord());

    const second = recordMasteryCompletion(after, {
      mapId: "cache",
      masteredKeys: [
        "callout-to-zone:cache-mid",
        "zone-to-callout:cache-mid",
        "zone-to-callout:cache-a",
      ],
      stats: {
        ...createStats(),
        attempts: 8,
        correct: 8,
        mistakes: 0,
        score: 8,
        elapsedMs: 65_000,
      },
    });
    expect(second.records.cache.mastery).toEqual({
      completions: 2,
      bestScore: 8,
      bestAccuracy: 1,
      bestTimeMs: 65_000,
    });
    expect(second.lifetime.cache.masteredEver).toEqual({
      "callout-to-zone": ["cache-a", "cache-mid"],
      "zone-to-callout": ["cache-a", "cache-mid"],
    });
  });
});
