import { pointInZone } from "./geometry";
import type { Callout, Point } from "./types";

export interface TextValidation {
  correct: boolean;
  matchedAlias?: string;
}

export function normalizeAnswer(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function validateTextAnswer(callout: Callout, value: string): TextValidation {
  const normalized = normalizeAnswer(value);
  if (!normalized) return { correct: false };

  if (normalized === normalizeAnswer(callout.name)) {
    return { correct: true };
  }

  for (const alias of callout.aliases) {
    if (normalized === normalizeAnswer(alias)) {
      return { correct: true, matchedAlias: alias };
    }
  }

  return { correct: false };
}

export function validateClickAnswer(callout: Callout, point: Point): boolean {
  return pointInZone(callout.zone, point);
}
