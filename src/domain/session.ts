import { findCalloutsAtPoint } from "./geometry";
import { scoreAttempt } from "./scoring";
import type { Answer, Callout, Evaluation, MapDef, Question, SessionStats } from "./types";
import { normalizeAnswer, validateClickAnswer, validateTextAnswer } from "./validation";

function sharesName(a: Callout, b: Callout): boolean {
  const aNames = new Set([a.name, ...a.aliases].map(normalizeAnswer).filter(Boolean));
  return [b.name, ...b.aliases].some((name) => aNames.has(normalizeAnswer(name)));
}

export function evaluateAnswer(
  map: MapDef,
  question: Question,
  answer: Answer,
  stats: SessionStats,
  acceptSharedNames = false,
): { evaluation: Evaluation; stats: SessionStats } {
  const callout = map.callouts.find((entry) => entry.id === question.calloutId);
  if (!callout) throw new Error(`Unknown callout: ${question.calloutId}`);

  let correct = false;
  let matchedAlias: string | undefined;

  if (answer.kind === "point") {
    correct = validateClickAnswer(callout, answer.point);
    if (!correct && acceptSharedNames) {
      correct = findCalloutsAtPoint(map, answer.point).some(
        (entry) => entry.id !== callout.id && sharesName(entry, callout),
      );
    }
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
