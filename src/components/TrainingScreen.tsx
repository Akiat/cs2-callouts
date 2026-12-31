import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import type { ExploreState, FixedSession } from "../app/types";
import { getMapById } from "../data/maps";
import { applyRepereMode } from "../data/repere";
import { findCalloutsAtPoint } from "../domain/geometry";
import { formatDuration } from "../domain/scoring";
import { masteryProgress, unitKey } from "../domain/mastery";
import type { Answer, Evaluation, MapDef, Point, Question, TrainingMode } from "../domain/types";
import type { PersistedState } from "../domain/persistence";
import { FeedbackPanel } from "./FeedbackPanel";
import { RadarMap, type ExploreResult } from "./RadarMap";
import "./TrainingScreen.css";
import { useI18n } from "../i18n";

interface TrainingScreenProps {
  mode: TrainingMode;
  map: MapDef;
  persisted: PersistedState;
  fixed: FixedSession | null;
  explore: ExploreState | null;
  nextLocked: boolean;
  repere: boolean;
  autoAdvance: boolean;
  onAutoAdvanceChange: (enabled: boolean) => void;
  onFixedAnswer: (answer: Answer) => void;
  onFixedNext: () => void;
  onMasteryAnswer: (answer: Answer) => void;
  onMasteryNext: () => void;
  onExplorePoint: (point: Point) => void;
  onExploreClear: () => void;
  onReset: () => void;
}

function isLastMasteryQuestion(map: MapDef, active: NonNullable<PersistedState["activeMastery"]>): boolean {
  if (!active.currentQuestion) return false;
  const key = unitKey(active.currentQuestion);
  const mastered = new Set(active.masteredKeys);
  mastered.add(key);
  return masteryProgress(map, "both", mastered).masteredUnits ===
    masteryProgress(map, "both", new Set()).totalUnits;
}

const AUTO_ADVANCE_DELAY_MS = 1200;

export function TrainingScreen(props: TrainingScreenProps) {
  const { lang, t } = useI18n();
  const {
    mode,
    map,
    persisted,
    fixed,
    explore,
    nextLocked,
    repere,
    autoAdvance,
    onAutoAdvanceChange,
    onFixedAnswer,
    onFixedNext,
    onMasteryAnswer,
    onMasteryNext,
    onExplorePoint,
    onExploreClear,
    onReset,
  } = props;

  const active = mode === "mastery" ? persisted.activeMastery : null;
  const masteryMap = active ? applyRepereMode(getMapById(active.mapId) ?? map, repere) : map;
  const [typed, setTyped] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const nextHandlerRef = useRef<() => void>(() => {});

  const fixedQuestion: Question | null = fixed ? fixed.questions[fixed.index] ?? null : null;
  const masteryQuestion: Question | null = active?.currentQuestion ?? null;
  const question: Question | null =
    mode === "mastery" ? masteryQuestion : mode === "explore" ? null : fixedQuestion;
  const targetCallout = question
    ? (mode === "mastery" ? masteryMap : map).callouts.find((callout) => callout.id === question.calloutId) ?? null
    : null;
  const targetName = targetCallout?.name ?? "";

  const phase: "question" | "feedback" | "explore" =
    mode === "explore" ? "explore" : mode === "mastery" ? (active?.phase ?? "question") : (fixed?.phase ?? "question");
  const evaluation: Evaluation | null =
    mode === "mastery" ? (active?.lastEvaluation ?? null) : (fixed?.lastEvaluation ?? null);
  nextHandlerRef.current = mode === "mastery" ? onMasteryNext : onFixedNext;

  const activeMap = mode === "mastery" ? masteryMap : map;
  const clickDirection = question?.direction === "callout-to-zone";
  const clickPhase = phase === "question" && clickDirection;
  const clickedCallout =
    mode !== "explore" &&
    phase === "feedback" &&
    evaluation &&
    evaluation.answer.kind === "point" &&
    !evaluation.correct
      ? findCalloutsAtPoint(activeMap, evaluation.answer.point)[0] ?? null
      : null;
  const textQuestion = question !== null && !clickDirection;

  const questionKey = question
    ? `${mode}-${question.direction}-${question.calloutId}-${mode === "mastery" ? (active?.masteredKeys.length ?? 0) : (fixed?.index ?? 0)}`
    : "";

  useEffect(() => {
    setTyped("");
    if (textQuestion && phase === "question") {
      inputRef.current?.focus();
    }
  }, [questionKey, textQuestion, phase]);

  useEffect(() => {
    if (!autoAdvance || phase !== "feedback" || !evaluation?.correct || nextLocked) return;
    const timer = window.setTimeout(() => nextHandlerRef.current(), AUTO_ADVANCE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [autoAdvance, phase, evaluation, nextLocked]);

  useEffect(() => {
    if (phase !== "feedback") return;
    function handleKey(event: KeyboardEvent) {
      if (event.key !== "Enter") return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "BUTTON" || tag === "A" || tag === "INPUT" || tag === "TEXTAREA") return;
      if (nextLocked) return;
      if (mode === "mastery") onMasteryNext();
      else onFixedNext();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [phase, nextLocked, mode, onFixedNext, onMasteryNext]);

  const fixedStats = fixed?.stats ?? null;
  const masteryStats = active?.stats ?? null;

  const exploreResult: ExploreResult | null = explore?.result ?? null;
  const explorePrimary = exploreResult?.primaryId
    ? map.callouts.find((callout) => callout.id === exploreResult.primaryId) ?? null
    : null;

  // Radar overlays are computed per mode so reverse questions never leak a label.
  let radarTargetId: string | null = null;
  let radarTargetKind: "target" | "correct" = "target";
  let radarRevealLabel: string | null = null;
  let radarAnswerPoint: Point | null = null;
  let radarAnswerCorrect: boolean | null = null;
  let radarShowTargetCenter = false;

  if (mode !== "explore" && targetCallout) {
    if (phase === "question") {
      if (!clickDirection) {
        radarTargetId = targetCallout.id;
        radarTargetKind = "target";
      }
    } else if (evaluation) {
      if (!clickDirection) {
        radarTargetId = targetCallout.id;
        radarTargetKind = "correct";
        if (!evaluation.correct) {
          radarRevealLabel = t("radar.correctAnswer", { name: targetName });
        }
      } else {
        radarTargetId = targetCallout.id;
        radarTargetKind = "correct";
        if (!evaluation.correct) {
          radarRevealLabel = t("radar.correctZone", { name: targetName });
          radarShowTargetCenter = true;
        }
      }
      if (evaluation.answer.kind === "point") {
        radarAnswerPoint = evaluation.answer.point;
        radarAnswerCorrect = evaluation.correct;
      }
    }
  }

  const interactive = mode === "explore" || clickPhase;
  const hoverEnabled = interactive;

  function submitText(event: FormEvent) {
    event.preventDefault();
    if (!typed.trim() || phase !== "question") return;
    const answer: Answer = { kind: "text", text: typed };
    if (mode === "mastery") onMasteryAnswer(answer);
    else onFixedAnswer(answer);
  }

  function skipQuestion() {
    if (phase !== "question") return;
    if (mode === "mastery") onMasteryAnswer({ kind: "skipped" });
    else onFixedAnswer({ kind: "skipped" });
  }

  const lastFixed = fixed ? fixed.index === fixed.questions.length - 1 : false;
  const masteryLastQuestion =
    mode === "mastery" && active && evaluation?.correct && isLastMasteryQuestion(masteryMap, active);
  const nextLabel =
    mode === "mastery"
      ? masteryLastQuestion
        ? t("training.seeResults")
        : t("training.nextQuestion")
      : lastFixed
        ? t("training.seeResults")
        : t("training.nextQuestion");

  let masteryNote: string | null = null;
  if (mode === "mastery" && evaluation && active && question) {
    if (evaluation.correct) {
      const progress = masteryProgress(masteryMap, "both", new Set(active.masteredKeys));
      masteryNote =
        progress.masteredCallouts === progress.totalCallouts
          ? t("training.masteredAllNote")
          : t("training.masteredLeavesNote");
    } else {
      masteryNote = t("training.stillPoolNote");
    }
  }

  const currentStats = mode === "mastery" ? masteryStats : fixedStats;
  const questionChip = fixed
    ? t("training.question", { current: fixed.index + 1, total: fixed.questions.length })
    : mode === "mastery"
      ? t("training.infiniteMastery")
      : "";

  return (
    <main className={`training-screen mode-${mode} phase-${phase}`}>
      <aside
        className={`side-panel${phase === "feedback" ? " is-feedback" : ""}${mode === "explore" ? " is-explore" : ""}${exploreResult ? " has-result" : ""}`}
        aria-label={t("training.panelAria")}
      >
        {mode === "mastery" && active && masteryStats && (
          <MasteryStrip
            map={masteryMap}
            masteredKeys={active.masteredKeys}
            stats={masteryStats}
          />
        )}

        {mode === "explore" && explore ? (
          <>
            <div className={`prompt-block${exploreResult ? " is-compact" : ""}`}>
              <div className="prompt-tag">{t("training.exploreTag")}</div>
              {!exploreResult && (
                <h1 className="prompt-title prompt-title-compact">{t("training.exploreTitle")}</h1>
              )}
            </div>

            {exploreResult ? (
              <div className="explore-result" role="status" aria-live="polite">
                <div className="explore-result-head">
                  <span className="result-label">{t("training.calloutAtSpot")}</span>
                  <button
                    type="button"
                    className="button button-ghost button-small explore-close"
                    onClick={onExploreClear}
                    data-testid="explore-close"
                  >
                    {t("training.clear")}
                  </button>
                </div>
                {exploreResult.label ? (
                  <strong className="result-name">{exploreResult.label}</strong>
                ) : (
                  <strong className="result-name is-empty">{t("training.noCallout")}</strong>
                )}
                {explorePrimary && explorePrimary.aliases.length > 0 && (
                  <p className="result-aliases">
                    <span>{t("training.aliasesLabel")}</span> {explorePrimary.aliases.join(", ")}
                  </p>
                )}
                {explorePrimary?.description?.[lang] && (
                  <p className="result-description">{explorePrimary.description[lang]}</p>
                )}
              </div>
            ) : (
              <div className="explore-empty">
                <span className="explore-target-icon" aria-hidden="true" />
                <p>{t("training.noSelection")}</p>
              </div>
            )}

            <div className="explore-history">
              <div className="history-heading">{t("training.recentlyFound")}</div>
              {explore.history.length === 0 ? (
                <p className="history-empty">{t("training.historyEmpty")}</p>
              ) : (
                <ol className="history-list">
                  {explore.history.map((entry) => (
                    <li key={entry.id}>{entry.name}</li>
                  ))}
                </ol>
              )}
            </div>
          </>
        ) : targetCallout && question ? (
          <>
            {phase === "question" && (
              <div className="prompt-block">
                <div className="prompt-head">
                  <div className="prompt-tag">
                    {clickDirection ? t("training.whereIs") : t("training.nameZone")}
                  </div>
                  <button
                    type="button"
                    className="auto-next-toggle"
                    role="switch"
                    aria-checked={autoAdvance}
                    title={t("training.autoNextHint")}
                    onClick={() => onAutoAdvanceChange(!autoAdvance)}
                    data-testid="auto-next-toggle"
                  >
                    <span>{t("training.autoNext")}</span>
                    <span className="auto-next-track" aria-hidden="true">
                      <span className="auto-next-thumb" />
                    </span>
                  </button>
                </div>
                {clickDirection ? (
                  <h1 className="prompt-title" data-testid="prompt-name">
                    {targetName}
                  </h1>
                ) : (
                  <h1 className="prompt-title prompt-title-question">
                    {t("training.whichCallout")}
                  </h1>
                )}
              </div>
            )}

            {phase === "question" ? (
              <QuestionTools
                textMode={Boolean(textQuestion)}
                typed={typed}
                setTyped={setTyped}
                inputRef={inputRef}
                onSubmit={submitText}
                onSkip={skipQuestion}
              />
            ) : (
              evaluation && (
                <FeedbackPanel
                  evaluation={evaluation}
                  targetName={targetName}
                  targetDescription={targetCallout?.description?.[lang]}
                  targetAliases={targetCallout?.aliases}
                  clickedName={clickedCallout?.name ?? null}
                  clickedDescription={clickedCallout?.description?.[lang] ?? null}
                  clickedAliases={clickedCallout?.aliases}
                  nextLabel={nextLabel}
                  nextDisabled={nextLocked}
                  note={masteryNote}
                  onNext={mode === "mastery" ? onMasteryNext : onFixedNext}
                />
              )
            )}
          </>
        ) : (
          <div className="panel-empty">{t("training.preparingMap")}</div>
        )}
      </aside>

      <section className="stage" aria-label={t("training.mapAria", { map: map.displayName })}>
        <div className="stage-hud">
          <div className="hud-left">
            <span className="score-box hud-map-chip">
              <span className="hud-label">{t("training.mapLabel")}</span>
              <strong className="hud-map-value panel-map">{map.displayName}</strong>
            </span>
            {mode !== "explore" && currentStats && (
              <span className="score-box" data-testid="score-chip">
                <span className="hud-label">{t("training.score")}</span>
                <strong className="score-value" data-testid="score-value">
                  {currentStats.score}
                </strong>
              </span>
            )}
          </div>
          <div className="hud-right">
            {mode !== "explore" && questionChip && (
              <span className="hud-chip hud-question" data-testid="question-chip">
                {questionChip}
              </span>
            )}
            {mode !== "explore" && currentStats && (
              <>
                <span className="hud-chip hud-time" data-testid="time-chip">
                  {t("training.time", { time: formatDuration(currentStats.elapsedMs) })}
                </span>
                <button
                  type="button"
                  className="hud-reset-button"
                  onClick={onReset}
                  aria-label={t("training.reset")}
                  title={t("training.reset")}
                  data-testid="reset-button"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                </button>
              </>
            )}
          </div>
        </div>
        <div className="map-board">
          <div className="map-frame">
            <RadarMap
              map={mode === "mastery" ? masteryMap : map}
              interactive={interactive}
              hoverEnabled={hoverEnabled}
              targetId={radarTargetId}
              targetKind={radarTargetKind}
              revealLabel={radarRevealLabel}
              answerPoint={radarAnswerPoint}
              answerCorrect={radarAnswerCorrect}
              showTargetCenter={radarShowTargetCenter}
              exploreResult={mode === "explore" ? exploreResult : null}
              showHoverLabel={mode === "explore"}
              onPoint={(point) => {
                if (mode === "explore") {
                  onExplorePoint(point);
                } else if (clickPhase) {
                  const answer: Answer = { kind: "point", point };
                  if (mode === "mastery") onMasteryAnswer(answer);
                  else onFixedAnswer(answer);
                }
              }}
            />
          </div>
        </div>
      </section>
    </main>
  );
}

interface QuestionToolsProps {
  textMode: boolean;
  typed: string;
  setTyped: (value: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  onSubmit: (event: FormEvent) => void;
  onSkip: () => void;
}

function QuestionTools({
  textMode,
  typed,
  setTyped,
  inputRef,
  onSubmit,
  onSkip,
}: QuestionToolsProps) {
  const { t } = useI18n();
  return (
    <div className="question-tools">
      {textMode && (
        <form className="answer-form" onSubmit={onSubmit}>
          <label className="sr-only" htmlFor="answer-input">
            {t("training.answerLabel")}
          </label>
          <div className="answer-input-row">
            <input
              id="answer-input"
              ref={inputRef}
              className="answer-input"
              type="text"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder={t("training.answerPlaceholder")}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              data-testid="answer-input"
            />
            <button
              type="submit"
              className="button button-primary answer-submit"
              disabled={!typed.trim()}
              data-testid="submit-answer"
            >
              {t("tool.check")}
            </button>
          </div>
        </form>
      )}

      <div className="tool-row">
        <button type="button" className="tool-button tool-skip" onClick={onSkip} data-testid="skip-button">
          <span className="tool-label">{textMode ? t("training.skipText") : t("training.skip")}</span>
          <span className="tool-sub">{t("training.skipSub")}</span>
        </button>
      </div>
    </div>
  );
}

function MasteryStrip({
  map,
  masteredKeys,
  stats,
}: {
  map: MapDef;
  masteredKeys: readonly string[];
  stats: FixedSession["stats"];
}) {
  const { t } = useI18n();
  const progress = masteryProgress(map, "both", new Set(masteredKeys));
  const percent = progress.totalCallouts === 0 ? 0 : (progress.masteredCallouts / progress.totalCallouts) * 100;
  return (
    <div className="mastery-strip">
      <div className="mastery-top">
        <div className="mastery-head">
          <span className="mastery-label">{t("training.mastered")}</span>
          <strong className="mastery-count" data-testid="mastery-count">
            {progress.masteredCallouts}
            <span>/{progress.totalCallouts}</span>
          </strong>
        </div>
        <div className="mastery-foot">
          <span className="mastery-label">{t("training.mistakes")}</span>
          <strong className="mastery-mistakes" data-testid="mastery-mistakes">
            {stats.mistakes}
          </strong>
        </div>
      </div>
      <div
        className="progress-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={progress.totalCallouts}
        aria-valuenow={progress.masteredCallouts}
        aria-label={t("training.mastered")}
      >
        <div className="progress-fill" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
