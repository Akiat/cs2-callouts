import type { MasteryProgress } from "../domain/mastery";
import type {
  Evaluation,
  MasteryDirection,
  Question,
  SessionStats,
  TrainingMode,
} from "../domain/types";

export type View = "select" | "training" | "complete" | "records";

export interface FixedSession {
  mode: "classic" | "reverse";
  mapId: string;
  questions: Question[];
  index: number;
  stats: SessionStats;
  phase: "question" | "feedback";
  lastEvaluation: Evaluation | null;
}

export interface CompleteSummary {
  mode: Exclude<TrainingMode, "explore">;
  mapId: string;
  direction: MasteryDirection;
  stats: SessionStats;
  mastery?: MasteryProgress;
}

export interface ExploreState {
  mapId: string;
  result: {
    point: { x: number; y: number };
    primaryId: string | null;
    label: string | null;
  } | null;
  history: Array<{ id: string; name: string }>;
}
