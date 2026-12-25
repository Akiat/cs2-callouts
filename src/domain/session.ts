import { scoreAttempt } from "./scoring";
import type { Answer, Evaluation, MapDef, Question, SessionStats } from "./types";
import { validateClickAnswer, validateTextAnswer } from "./validation";

export function evaluateAnswer(
  map: MapDef,
  question: Question,
  answer: Answer,
  stats: SessionStats,
): { evaluation: Evaluation; stats: SessionStats } {
  const callout = map.callouts.find((entry) => entry.id === question.calloutId);
  if (!callout) throw new Error(`Unknown callout: ${question.calloutId}`);

  let correct = false;
  let matchedAlias: string | undefined;

  if (answer.kind === "point") {
    correct = validateClickAnswer(callout, answer.point);
  } else if (answer.kind === "text") {
    const validation = validateTextAnswer(callout, answer.text, map.callouts);
    correct = validation.correct;
    matchedAlias = validation.matchedAlias;
  }

  const scored = scoreAttempt(stats, correct);
  return {
    stats: scored.stats,
    evaluation: {
      question,
      answer,
      correct,
      pointsAwarded: scored.pointsAwarded,
      ...(matchedAlias ? { matchedAlias } : {}),
    },
  };
}
