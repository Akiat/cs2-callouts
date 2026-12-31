import { describe, expect, it } from "vitest";
import { createStats, accuracy } from "../src/domain/scoring";
import { evaluateAnswer } from "../src/domain/session";
import type { Answer, Question } from "../src/domain/types";
import { getMapById } from "../src/data/maps";
import { applyRepereMode } from "../src/data/repere";

const mirage = getMapById("mirage")!;
const stairs = mirage.callouts.find((callout) => callout.name === "Stairs")!;

function question(direction: Question["direction"]): Question {
  return { calloutId: stairs.id, direction };
}

describe("answer evaluation", () => {
  it("accepts a click inside the target zone for one point", () => {
    const result = evaluateAnswer(
      mirage,
      question("callout-to-zone"),
      { kind: "point", point: { x: 53, y: 63 } },
      createStats(),
    );
    expect(result.evaluation.correct).toBe(true);
    expect(result.evaluation.pointsAwarded).toBe(1);
    expect(result.stats.score).toBe(1);
    expect(result.stats.correct).toBe(1);
  });

  it("rejects a click outside the target zone without awarding points", () => {
    const result = evaluateAnswer(
      mirage,
      question("callout-to-zone"),
      { kind: "point", point: { x: 5, y: 5 } },
      createStats(),
    );
    expect(result.evaluation.correct).toBe(false);
    expect(result.evaluation.pointsAwarded).toBe(0);
    expect(result.stats.score).toBe(0);
    expect(result.stats.mistakes).toBe(1);
  });

  it("accepts text answers and reports the matched alias", () => {
    const nuke = getMapById("nuke")!;
    const squeaky = nuke.callouts.find((callout) => callout.name === "Squeaky")!;
    const result = evaluateAnswer(
      nuke,
      { calloutId: squeaky.id, direction: "zone-to-callout" },
      { kind: "text", text: "  squeaky   door " },
      createStats(),
    );
    expect(result.evaluation.correct).toBe(true);
    expect(result.evaluation.matchedAlias).toBe("Squeaky Door");
    expect(result.stats.correct).toBe(1);
    expect(result.stats.score).toBe(1);
  });

  it("rejects wrong text and empty text", () => {
    for (const text of ["Long", "", "   "]) {
      const result = evaluateAnswer(
        mirage,
        question("zone-to-callout"),
        { kind: "text", text },
        createStats(),
      );
      expect(result.evaluation.correct).toBe(false);
      expect(result.stats.mistakes).toBe(1);
      expect(result.stats.score).toBe(0);
    }
  });

  it("counts a skip as a non-correct attempt without changing the score", () => {
    let stats = createStats();
    for (let index = 0; index < 3; index++) {
      stats = evaluateAnswer(
        mirage,
        question("callout-to-zone"),
        { kind: "point", point: { x: 53, y: 63 } },
        stats,
      ).stats;
    }
    expect(stats.score).toBe(3);

    const skipped: Answer = { kind: "skipped" };
    const result = evaluateAnswer(mirage, question("callout-to-zone"), skipped, stats);
    expect(result.evaluation.correct).toBe(false);
    expect(result.evaluation.pointsAwarded).toBe(0);
    expect(result.stats.score).toBe(3);
    expect(result.stats.mistakes).toBe(1);
    expect(result.stats.attempts).toBe(4);
    expect(accuracy(result.stats)).toBe(0.75);
  });

  it("accepts clicking either zone when duplicate FR PRO names are shared", () => {
    const cache = applyRepereMode(getMapById("cache")!, true);
    const aDefault = cache.callouts.find((callout) => callout.id === "cache-a-default")!;
    const answer: Answer = { kind: "point", point: { x: 32.5, y: 78.5 } };
    const question: Question = { calloutId: aDefault.id, direction: "callout-to-zone" };

    expect(evaluateAnswer(cache, question, answer, createStats()).evaluation.correct).toBe(false);
    expect(
      evaluateAnswer(cache, question, answer, createStats(), true).evaluation.correct,
    ).toBe(true);
  });

  it("keeps awarding exactly one point for five consecutive correct answers", () => {
    let stats = createStats();
    for (let index = 0; index < 5; index++) {
      stats = evaluateAnswer(
        mirage,
        question("callout-to-zone"),
        { kind: "point", point: { x: 53, y: 63 } },
        stats,
      ).stats;
    }
    expect(stats.score).toBe(5);
    expect(stats.correct).toBe(5);
  });
});
