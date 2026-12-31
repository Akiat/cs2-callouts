export interface Point {
  x: number;
  y: number;
}

export interface RectZone {
  kind: "rect";
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PolygonZone {
  kind: "polygon";
  points: readonly Point[];
}

export interface MultiPolygonZone {
  kind: "multipolygon";
  polygons: readonly (readonly Point[])[];
}

export type Zone = RectZone | PolygonZone | MultiPolygonZone;

export interface LocalizedText {
  fr: string;
  en: string;
}

export interface Callout {
  id: string;
  name: string;
  aliases: readonly string[];
  /** Accepted when typed, but never displayed as another name. */
  spellings?: readonly string[];
  zone: Zone;
  description?: LocalizedText;
  note?: string;
  /** Only names the parts of its zone that no regular callout covers. */
  fallback?: boolean;
}

export interface RadarAsset {
  src: string;
  width: number;
  height: number;
  credit?: string;
}

export interface MapDef {
  id: string;
  displayName: string;
  radar: RadarAsset;
  callouts: readonly Callout[];
}

export type Direction = "callout-to-zone" | "zone-to-callout";

export type MasteryDirection = Direction | "both";
export type MasteryOrder = "mixed" | "sequential";

export type TrainingMode = "classic" | "reverse" | "mastery" | "explore";

export interface Question {
  calloutId: string;
  direction: Direction;
}

export type Answer =
  | { kind: "point"; point: Point }
  | { kind: "text"; text: string }
  | { kind: "skipped" };

export interface Evaluation {
  question: Question;
  answer: Answer;
  correct: boolean;
  pointsAwarded: number;
  matchedAlias?: string;
}

export interface SessionStats {
  attempts: number;
  correct: number;
  mistakes: number;
  score: number;
  elapsedMs: number;
}

export interface MasteryUnit {
  calloutId: string;
  direction: Direction;
}
