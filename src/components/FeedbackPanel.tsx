import type { Evaluation } from "../domain/types";
import { useI18n } from "../i18n";

interface FeedbackPanelProps {
  evaluation: Evaluation;
  targetName: string;
  targetDescription?: string | null;
  targetAliases?: readonly string[];
  clickedName?: string | null;
  clickedDescription?: string | null;
  clickedAliases?: readonly string[];
  nextLabel: string;
  nextDisabled?: boolean;
  note?: string | null;
  onNext: () => void;
}

export function FeedbackPanel({
  evaluation,
  targetName,
  targetDescription = null,
  targetAliases = [],
  clickedName = null,
  clickedDescription = null,
  clickedAliases = [],
  nextLabel,
  nextDisabled = false,
  note = null,
  onNext,
}: FeedbackPanelProps) {
  const { t } = useI18n();
  const { answer, correct, matchedAlias, question } = evaluation;
  const skipped = answer.kind === "skipped";
  const clickMode = question.direction === "callout-to-zone";
  const typedAnswer = answer.kind === "text" ? answer.text.trim() : "";

  let verdict = t("feedback.notQuite");
  if (skipped) verdict = t("feedback.skipped");
  else if (correct) verdict = clickMode ? t("feedback.inZone") : t("feedback.correct");
  else verdict = clickMode ? t("feedback.wrongZone") : t("feedback.notQuite");

  const showWrongRow = !correct && !skipped;

  return (
    <div
      className={`feedback-panel ${correct ? "is-correct" : "is-wrong"}`}
      role="status"
      aria-live="polite"
    >
      <div className="feedback-body">
        <div className="feedback-verdict">{verdict}</div>

        <div className="feedback-row is-good">
          <div className="feedback-row-label">{t("feedback.correctAnswer")}</div>
          <div className="feedback-row-name">{targetName}</div>
          {targetDescription && <p className="feedback-row-desc">{targetDescription}</p>}
          {matchedAlias && (
            <p className="feedback-alias feedback-alias-accepted">
              {t("feedback.acceptedAlias", { alias: matchedAlias })}
            </p>
          )}
          {targetAliases.length > 0 && (
            <div className="feedback-alias">
              <span>{t("training.aliasesLabel")}</span> {targetAliases.join(", ")}
            </div>
          )}
        </div>

        {showWrongRow && (
          <div className={`feedback-row is-bad${clickedName || typedAnswer ? "" : " is-outside"}`}>
            <div className="feedback-row-label">
              {answer.kind === "text" ? t("feedback.yourAnswer") : t("feedback.youClicked")}
            </div>
            {answer.kind === "text" ? (
              <div className="feedback-row-name">{typedAnswer || "—"}</div>
            ) : clickedName ? (
              <>
                <div className="feedback-row-name">{clickedName}</div>
                {clickedDescription && <p className="feedback-row-desc">{clickedDescription}</p>}
                {clickedAliases.length > 0 && (
                  <div className="feedback-alias">
                    <span>{t("training.aliasesLabel")}</span> {clickedAliases.join(", ")}
                  </div>
                )}
              </>
            ) : (
              <p className="feedback-row-desc">{t("feedback.clickedOutside")}</p>
            )}
          </div>
        )}

        {note && <div className="feedback-note">{note}</div>}
      </div>

      <button
        type="button"
        className="button button-primary feedback-next"
        onClick={onNext}
        disabled={nextDisabled}
        data-testid="next-button"
      >
        <span>{nextLabel}</span>
        <span className="key" aria-hidden="true">
          ↵
        </span>
      </button>
    </div>
  );
}
