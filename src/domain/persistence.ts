import { createStats } from "./scoring";
import type { Language } from "../i18n";
import type {
  Answer,
  Direction,
  Evaluation,
  MasteryDirection,
  MasteryOrder,
  Question,
  SessionStats,
  TrainingMode,
} from "./types";

export const STORAGE_KEY = "cs2-callouts-trainer:v1";
export const STATE_VERSION = 1;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type QuestionCount = number | "all";
export type MapBoardTone = "dark" | "light";
export type ThemeMode = "light" | "dark";

export interface PersistedSettings {
  lastMapId: string | null;
  lastMode: TrainingMode;
  lastDirection: MasteryDirection;
  masteryOrder: MasteryOrder;
  autoAdvance: boolean;
  repere: boolean;
  classicCount: QuestionCount;
  reverseCount: QuestionCount;
  language: Language;
  theme: ThemeMode;
  mapBoard: MapBoardTone;
}

export interface LifetimeSummary {
  masteredEver: Record<Direction, string[]>;
}

export type RecordMode = "classic" | "reverse" | "mastery";

export interface ModeRecord {
  completions: number;
  bestScore: number | null;
  bestAccuracy: number | null;
  bestTimeMs: number | null;
}

export type MapRecords = Record<RecordMode, ModeRecord>;

export interface MasterySnapshot {
  mapId: string;
  direction: MasteryDirection;
  masteredKeys: string[];
  lastUnitKey: string | null;
  stats: SessionStats;
  currentQuestion: Question | null;
  phase: "question" | "feedback";
  lastEvaluation: Evaluation | null;
}

export interface PersistedState {
  version: typeof STATE_VERSION;
  settings: PersistedSettings;
  lifetime: Record<string, LifetimeSummary>;
  records: Record<string, MapRecords>;
  activeMastery: MasterySnapshot | null;
}

export const RECORD_MODES: readonly RecordMode[] = ["classic", "reverse", "mastery"];

const MODES: readonly TrainingMode[] = ["classic", "reverse", "mastery", "explore"];
const MASTERY_DIRECTIONS: readonly MasteryDirection[] = [
  "callout-to-zone",
  "zone-to-callout",
  "both",
];
const QUESTIONS_DIRECTIONS: readonly Direction[] = ["callout-to-zone", "zone-to-callout"];

export function emptyLifetime(): LifetimeSummary {
  return {
    masteredEver: { "callout-to-zone": [], "zone-to-callout": [] },
  };
}

export function emptyModeRecord(): ModeRecord {
  return {
    completions: 0,
    bestScore: null,
    bestAccuracy: null,
    bestTimeMs: null,
  };
}

export function emptyMapRecords(): MapRecords {
  return {
    classic: emptyModeRecord(),
    reverse: emptyModeRecord(),
    mastery: emptyModeRecord(),
  };
}

export function createDefaultState(): PersistedState {
  return {
    version: STATE_VERSION,
    settings: {
      lastMapId: null,
      lastMode: "classic",
      lastDirection: "both",
      masteryOrder: "mixed",
      autoAdvance: false,
      repere: false,
      classicCount: 10,
      reverseCount: 40,
      language: "en",
      theme: "light",
      mapBoard: "light",
    },
    lifetime: {},
    records: {},
    activeMastery: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isQuestion(value: unknown): value is Question {
  return (
    isRecord(value) &&
    typeof value.calloutId === "string" &&
    QUESTIONS_DIRECTIONS.includes(value.direction as Direction)
  );
}

function isAnswer(value: unknown): value is Answer {
  if (!isRecord(value)) return false;
  if (value.kind === "skipped") return true;
  if (value.kind === "text") return typeof value.text === "string";
  if (value.kind === "point") {
    return isRecord(value.point) && isFiniteNumber(value.point.x) && isFiniteNumber(value.point.y);
  }
  return false;
}

function parseStats(value: unknown): SessionStats | null {
  if (!isRecord(value)) return null;
  if (
    !isFiniteNumber(value.attempts) ||
    !isFiniteNumber(value.correct) ||
    !isFiniteNumber(value.mistakes) ||
    !isFiniteNumber(value.score) ||
    !isFiniteNumber(value.elapsedMs)
  ) {
    return null;
  }
  return {
    attempts: value.attempts,
    correct: value.correct,
    mistakes: value.mistakes,
    score: value.score,
    elapsedMs: value.elapsedMs,
  };
}

function isEvaluation(value: unknown): value is Evaluation {
  if (!isRecord(value)) return false;
  return (
    isQuestion(value.question) &&
    isAnswer(value.answer) &&
    typeof value.correct === "boolean" &&
    isFiniteNumber(value.pointsAwarded)
  );
}

function parseMasterySnapshot(value: unknown): MasterySnapshot | null {
  if (!isRecord(value)) return null;
  const stats = parseStats(value.stats);
  if (!stats) return null;
  if (
    typeof value.mapId !== "string" ||
    !MASTERY_DIRECTIONS.includes(value.direction as MasteryDirection) ||
    !Array.isArray(value.masteredKeys) ||
    !value.masteredKeys.every((key) => typeof key === "string") ||
    (value.lastUnitKey !== null && typeof value.lastUnitKey !== "string") ||
    (value.currentQuestion !== null && !isQuestion(value.currentQuestion)) ||
    (value.phase !== "question" && value.phase !== "feedback") ||
    (value.lastEvaluation !== null && !isEvaluation(value.lastEvaluation))
  ) {
    return null;
  }
  return {
    mapId: value.mapId,
    // Mastery always trains both directions now; older saves may still carry a single direction.
    direction: "both",
    masteredKeys: [...value.masteredKeys],
    lastUnitKey: value.lastUnitKey,
    stats,
    currentQuestion: value.currentQuestion,
    phase: value.phase,
    lastEvaluation: value.lastEvaluation,
  };
}

function parseLifetime(value: unknown): LifetimeSummary | null {
  if (!isRecord(value) || !isRecord(value.masteredEver)) return null;
  const mastered = value.masteredEver;
  if (
    !Array.isArray(mastered["callout-to-zone"]) ||
    !Array.isArray(mastered["zone-to-callout"]) ||
    !mastered["callout-to-zone"].every((id) => typeof id === "string") ||
    !mastered["zone-to-callout"].every((id) => typeof id === "string")
  ) {
    return null;
  }
  return {
    masteredEver: {
      "callout-to-zone": [...mastered["callout-to-zone"]],
      "zone-to-callout": [...mastered["zone-to-callout"]],
    },
  };
}

function parseModeRecord(value: unknown): ModeRecord | null {
  if (!isRecord(value)) return null;
  const { completions, bestScore, bestAccuracy, bestTimeMs } = value;
  if (!isFiniteNumber(completions) || completions < 0) return null;
  if (bestScore !== null && !isFiniteNumber(bestScore)) return null;
  if (bestAccuracy !== null && !isFiniteNumber(bestAccuracy)) return null;
  if (bestTimeMs !== null && !isFiniteNumber(bestTimeMs)) return null;
  return {
    completions,
    bestScore: bestScore ?? null,
    bestAccuracy: bestAccuracy ?? null,
    bestTimeMs: bestTimeMs ?? null,
  };
}

function parseMapRecords(value: unknown): MapRecords | null {
  if (!isRecord(value)) return null;
  const result = emptyMapRecords();
  for (const mode of RECORD_MODES) {
    const raw = value[mode];
    if (raw === undefined) continue;
    const parsed = parseModeRecord(raw);
    if (!parsed) return null;
    result[mode] = parsed;
  }
  return result;
}

function parseQuestionCount(value: unknown, fallback: number): QuestionCount {
  if (value === "all") return "all";
  if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 999) return value;
  return fallback;
}

function legacyMasteryRecord(entry: Record<string, unknown>): ModeRecord | null {
  const completions = isFiniteNumber(entry.masteryCompletions) ? entry.masteryCompletions : 0;
  if (completions <= 0) return null;
  const bestAccuracy = isFiniteNumber(entry.bestAccuracy) ? entry.bestAccuracy : null;
  const bestTimeMs = isFiniteNumber(entry.bestTimeMs) ? entry.bestTimeMs : null;
  return { completions, bestScore: null, bestAccuracy, bestTimeMs };
}

export function parseState(raw: string): PersistedState | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== STATE_VERSION) return null;
  if (!isRecord(parsed.settings) || !isRecord(parsed.lifetime)) return null;
  if (parsed.records !== undefined && !isRecord(parsed.records)) return null;

  const settings = parsed.settings;
  const lastMapId = settings.lastMapId;
  if (lastMapId !== null && typeof lastMapId !== "string") return null;
  if (!MODES.includes(settings.lastMode as TrainingMode)) return null;
  if (!MASTERY_DIRECTIONS.includes(settings.lastDirection as MasteryDirection)) return null;

  const lifetime: Record<string, LifetimeSummary> = {};
  const legacyMastery = new Map<string, ModeRecord>();
  for (const [mapId, entry] of Object.entries(parsed.lifetime)) {
    const parsedLifetime = parseLifetime(entry);
    if (!parsedLifetime) return null;
    lifetime[mapId] = parsedLifetime;
    const legacy = legacyMasteryRecord(entry as Record<string, unknown>);
    if (legacy) legacyMastery.set(mapId, legacy);
  }

  const records: Record<string, MapRecords> = {};
  if (isRecord(parsed.records)) {
    for (const [mapId, entry] of Object.entries(parsed.records)) {
      const parsedRecords = parseMapRecords(entry);
      if (!parsedRecords) return null;
      records[mapId] = parsedRecords;
    }
  }
  for (const [mapId, legacy] of legacyMastery) {
    const current = records[mapId] ?? emptyMapRecords();
    if (current.mastery.completions === 0) {
      current.mastery = {
        ...legacy,
        bestScore: current.mastery.bestScore,
      };
      records[mapId] = current;
    }
  }

  const theme: ThemeMode = settings.theme === "dark" ? "dark" : "light";
  const storedBoard =
    settings.mapBoard === "light" || settings.mapBoard === "dark" ? settings.mapBoard : null;
  // Older saves had no theme setting; let the map board follow the new default theme.
  const mapBoard: MapBoardTone =
    settings.theme === undefined || storedBoard === null
      ? theme
      : storedBoard;

  const activeMastery =
    parsed.activeMastery === null || parsed.activeMastery === undefined
      ? null
      : parseMasterySnapshot(parsed.activeMastery);
  if (parsed.activeMastery !== null && parsed.activeMastery !== undefined && !activeMastery) {
    return null;
  }

  const masteryOrder: MasteryOrder =
    settings.masteryOrder === "sequential" ? "sequential" : "mixed";

  return {
    version: STATE_VERSION,
    settings: {
      lastMapId,
      lastMode: settings.lastMode as TrainingMode,
      lastDirection: "both",
      masteryOrder,
      autoAdvance: settings.autoAdvance === true,
      repere: settings.repere === true,
      classicCount: parseQuestionCount(settings.classicCount, 10),
      reverseCount: parseQuestionCount(settings.reverseCount, 40),
      language: settings.language === "fr" ? "fr" : "en",
      theme,
      mapBoard,
    },
    lifetime,
    records,
    activeMastery,
  };
}

export function loadState(storage: StorageLike | null | undefined): PersistedState {
  if (!storage) return createDefaultState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    return parseState(raw) ?? createDefaultState();
  } catch {
    return createDefaultState();
  }
}

export function saveState(state: PersistedState, storage: StorageLike | null | undefined): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function browserStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getLifetime(state: PersistedState, mapId: string): LifetimeSummary {
  return state.lifetime[mapId] ?? emptyLifetime();
}

export function getMapRecords(state: PersistedState, mapId: string): MapRecords {
  return state.records[mapId] ?? emptyMapRecords();
}

export function recordSessionResult(
  state: PersistedState,
  mapId: string,
  mode: RecordMode,
  stats: SessionStats,
): PersistedState {
  const previous = getMapRecords(state, mapId);
  const current = previous[mode];
  const accuracy = stats.attempts === 0 ? 0 : stats.correct / stats.attempts;
  const next: ModeRecord = {
    completions: current.completions + 1,
    bestScore: current.bestScore === null ? stats.score : Math.max(current.bestScore, stats.score),
    bestAccuracy:
      current.bestAccuracy === null ? accuracy : Math.max(current.bestAccuracy, accuracy),
    bestTimeMs:
      current.bestTimeMs === null ? stats.elapsedMs : Math.min(current.bestTimeMs, stats.elapsedMs),
  };
  return {
    ...state,
    records: {
      ...state.records,
      [mapId]: {
        ...emptyMapRecords(),
        ...previous,
        [mode]: next,
      },
    },
  };
}

export function recordMasteryCompletion(
  state: PersistedState,
  snapshot: Pick<MasterySnapshot, "mapId" | "masteredKeys" | "stats">,
): PersistedState {
  const previous = getLifetime(state, snapshot.mapId);
  const masteredEver: Record<Direction, string[]> = {
    "callout-to-zone": [...previous.masteredEver["callout-to-zone"]],
    "zone-to-callout": [...previous.masteredEver["zone-to-callout"]],
  };

  for (const key of snapshot.masteredKeys) {
    const separator = key.indexOf(":");
    if (separator < 0) continue;
    const direction = key.slice(0, separator) as Direction;
    const calloutId = key.slice(separator + 1);
    if (!QUESTIONS_DIRECTIONS.includes(direction)) continue;
    if (!masteredEver[direction].includes(calloutId)) masteredEver[direction].push(calloutId);
  }
  masteredEver["callout-to-zone"].sort();
  masteredEver["zone-to-callout"].sort();

  const withRecord = recordSessionResult(state, snapshot.mapId, "mastery", snapshot.stats);
  return {
    ...withRecord,
    lifetime: { ...state.lifetime, [snapshot.mapId]: { masteredEver } },
    activeMastery: null,
  };
}

export function createEmptyMasterySnapshot(
  mapId: string,
  question: Question | null,
): MasterySnapshot {
  return {
    mapId,
    direction: "both",
    masteredKeys: [],
    lastUnitKey: null,
    stats: createStats(),
    currentQuestion: question,
    phase: "question",
    lastEvaluation: null,
  };
}
