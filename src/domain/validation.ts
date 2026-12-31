import { pointInZone } from "./geometry";
import type { Callout, Point } from "./types";

export interface TextValidation {
  correct: boolean;
  matchedAlias?: string;
}

interface AnswerForms {
  normalized: string;
  tokens: string[];
  spaced: string;
  compact: string;
}

export function normalizeAnswer(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function singularizeWord(word: string): string {
  if (word.length <= 2) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (/(?:ches|shes|xes|zes|sses)$/.test(word)) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function answerForms(value: string): AnswerForms {
  const normalized = normalizeAnswer(value);
  const tokens = normalized ? normalized.split(" ").map(singularizeWord) : [];
  return {
    normalized,
    tokens,
    spaced: tokens.join(" "),
    compact: tokens.join(""),
  };
}

function formsMatch(a: AnswerForms, b: AnswerForms): boolean {
  if (!a.normalized || !b.normalized) return false;
  return a.spaced === b.spaced || a.compact === b.compact;
}

function isOneEditAway(a: string, b: string): boolean {
  if (a === b) return true;
  const [longer, shorter] = a.length >= b.length ? [a, b] : [b, a];
  if (longer.length - shorter.length > 1) return false;

  if (longer.length === shorter.length) {
    const diffs: number[] = [];
    for (let index = 0; index < longer.length; index++) {
      if (longer[index] !== shorter[index]) diffs.push(index);
    }
    if (diffs.length === 1) return true;
    if (diffs.length === 2 && diffs[1] === diffs[0] + 1) {
      return (
        longer[diffs[0]] === shorter[diffs[1]] &&
        longer[diffs[1]] === shorter[diffs[0]]
      );
    }
    return false;
  }

  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < longer.length && j < shorter.length) {
    if (longer[i] === shorter[j]) {
      i++;
      j++;
      continue;
    }
    edits++;
    if (edits > 1) return false;
    i++;
  }
  const remaining = longer.length - i + (shorter.length - j);
  return edits + remaining === 1;
}

function tokensTypoMatch(a: AnswerForms, b: AnswerForms): boolean {
  if (a.tokens.length === 0 || a.tokens.length !== b.tokens.length) return false;
  let mismatch = false;
  for (let index = 0; index < a.tokens.length; index++) {
    if (a.tokens[index] === b.tokens[index]) continue;
    if (Math.min(a.tokens[index].length, b.tokens[index].length) < 5) return false;
    if (!isOneEditAway(a.tokens[index], b.tokens[index])) return false;
    mismatch = true;
  }
  return mismatch;
}

function matchesAnotherCallout(
  input: AnswerForms,
  target: Callout,
  callouts: readonly Callout[],
): boolean {
  const targetNames = new Set(
    [target.name, ...target.aliases].map(normalizeAnswer).filter(Boolean),
  );
  return callouts.some((entry) => {
    if (entry.id === target.id) return false;
    return [entry.name, ...entry.aliases, ...(entry.spellings ?? [])].some((candidate) => {
      if (targetNames.has(normalizeAnswer(candidate))) return false;
      return formsMatch(input, answerForms(candidate));
    });
  });
}

export function validateTextAnswer(
  callout: Callout,
  value: string,
  callouts: readonly Callout[] = [],
): TextValidation {
  const input = answerForms(value);
  if (!input.normalized) return { correct: false };

  if (input.normalized === normalizeAnswer(callout.name)) {
    return { correct: true };
  }

  for (const alias of callout.aliases) {
    if (input.normalized === normalizeAnswer(alias)) {
      return { correct: true, matchedAlias: alias };
    }
  }

  if (formsMatch(input, answerForms(callout.name))) {
    return { correct: true };
  }

  for (const alias of callout.aliases) {
    if (formsMatch(input, answerForms(alias))) {
      return { correct: true, matchedAlias: alias };
    }
  }

  if (callout.spellings?.some((spelling) => formsMatch(input, answerForms(spelling)))) {
    return { correct: true };
  }

  if (!matchesAnotherCallout(input, callout, callouts)) {
    if (tokensTypoMatch(input, answerForms(callout.name))) {
      return { correct: true };
    }
    for (const alias of callout.aliases) {
      if (tokensTypoMatch(input, answerForms(alias))) {
        return { correct: true, matchedAlias: alias };
      }
    }
  }

  return { correct: false };
}

export function validateClickAnswer(callout: Callout, point: Point): boolean {
  return pointInZone(callout.zone, point);
}
