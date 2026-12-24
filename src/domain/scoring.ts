import type { SessionStats } from "./types";

export const POINTS_PER_CORRECT = 1;

export function createStats(): SessionStats {
  return {
    attempts: 0,
    correct: 0,
    mistakes: 0,
    score: 0,
    elapsedMs: 0,
  };
}

export function pointsForAnswer(correct: boolean): number {
  return correct ? POINTS_PER_CORRECT : 0;
}

export function scoreAttempt(
  stats: SessionStats,
  correct: boolean,
): { stats: SessionStats; pointsAwarded: number } {
  const pointsAwarded = pointsForAnswer(correct);
  if (!correct) {
    return {
      pointsAwarded,
      stats: {
        ...stats,
        attempts: stats.attempts + 1,
        mistakes: stats.mistakes + 1,
      },
    };
  }

  return {
    pointsAwarded,
    stats: {
      ...stats,
      attempts: stats.attempts + 1,
      correct: stats.correct + 1,
      score: stats.score + pointsAwarded,
    },
  };
}

export function accuracy(stats: SessionStats): number {
  if (stats.attempts === 0) return 0;
  return stats.correct / stats.attempts;
}

export function formatAccuracy(stats: SessionStats): string {
  return `${Math.round(accuracy(stats) * 100)}%`;
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
