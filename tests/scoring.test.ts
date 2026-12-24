import { describe, expect, it } from "vitest";
import {
  accuracy,
  createStats,
  formatAccuracy,
  formatDuration,
  pointsForAnswer,
  scoreAttempt,
} from "../src/domain/scoring";

describe("scoring", () => {
  it("awards one point per correct answer and zero for mistakes", () => {
    expect(pointsForAnswer(true)).toBe(1);
    expect(pointsForAnswer(false)).toBe(0);
  });

  it("scores ten correct answers at ten points", () => {
    let stats = createStats();
    const awards: number[] = [];
    for (let index = 0; index < 10; index++) {
      const result = scoreAttempt(stats, true);
      stats = result.stats;
      awards.push(result.pointsAwarded);
    }
    expect(awards).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect(stats.score).toBe(10);
    expect(stats.correct).toBe(10);
    expect(stats.mistakes).toBe(0);
    expect(stats.attempts).toBe(10);
  });

  it("keeps the score unchanged on a mistake and counts accuracy", () => {
    let stats = createStats();
    for (const correct of [true, true, false, true]) {
      stats = scoreAttempt(stats, correct).stats;
    }
    expect(stats.score).toBe(3);
    expect(stats.attempts).toBe(4);
    expect(stats.correct).toBe(3);
    expect(stats.mistakes).toBe(1);
    expect(accuracy(stats)).toBeCloseTo(0.75);
    expect(formatAccuracy(stats)).toBe("75%");
  });

  it("formats elapsed time as minutes and seconds", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(65_400)).toBe("1:05");
    expect(formatDuration(3_600_000)).toBe("60:00");
  });
});
