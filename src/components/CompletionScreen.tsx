import type { CompleteSummary } from "../app/types";
import type { MapDef } from "../domain/types";
import { formatAccuracy, formatDuration } from "../domain/scoring";
import { useI18n } from "../i18n";
import "./CompletionScreen.css";

interface CompletionScreenProps {
  summary: CompleteSummary;
  map: MapDef;
  onRestart: () => void;
  onSelectMap: () => void;
}

function directionLabel(direction: CompleteSummary["direction"], t: (key: string) => string): string {
  if (direction === "both") return t("select.direction.both");
  return direction === "callout-to-zone" ? t("select.direction.c2z") : t("select.direction.z2c");
}

export function CompletionScreen({ summary, map, onRestart, onSelectMap }: CompletionScreenProps) {
  const { t } = useI18n();
  const { stats, mode, mastery } = summary;
  const isMastery = mode === "mastery";
  const title = isMastery
    ? t("completion.titleMastery")
    : mode === "reverse"
      ? t("completion.titleReverse")
      : t("completion.titleSession");
  const subtitle = isMastery
    ? t("completion.subtitleMastery", {
        map: map.displayName,
        direction: directionLabel(summary.direction, t),
      })
    : t(mode === "reverse" ? "completion.subtitleReverse" : "completion.subtitleClassic", {
        map: map.displayName,
      });

  const secondaryStats = [
    { label: t("completion.questions"), value: String(stats.attempts), testId: "completion-questions" },
    { label: t("completion.mistakes"), value: String(stats.mistakes), testId: "completion-mistakes" },
    { label: t("completion.totalTime"), value: formatDuration(stats.elapsedMs), testId: "completion-time" },
  ];

  return (
    <main className="completion-screen">
      <section className="completion-card" aria-labelledby="completion-title">
        <div className="completion-kicker">
          {isMastery ? t("completion.kickerMastery") : t("completion.kickerSession")}
        </div>
        <h1 id="completion-title">{title}</h1>
        <p className="completion-subtitle">{subtitle}</p>

        {isMastery && mastery && (
          <div className="completion-mastery">
            <span className="completion-check" aria-hidden="true">
              ✓
            </span>
            <div>
              <strong>
                {t("completion.calloutsMastered", {
                  mastered: mastery.masteredCallouts,
                  total: mastery.totalCallouts,
                })}
              </strong>
              <span>
                {t("completion.answersCompleted", {
                  units: mastery.masteredUnits,
                  totalUnits: mastery.totalUnits,
                })}
              </span>
            </div>
          </div>
        )}

        <div className="completion-result">
          <div className="completion-primary">
            <span className="completion-result-label">{t("completion.accuracy")}</span>
            <strong className="completion-accuracy" data-testid="completion-accuracy">
              {formatAccuracy(stats)}
            </strong>
          </div>
          <div className="completion-score-card">
            <span className="completion-result-label">{t("completion.score")}</span>
            <strong data-testid="completion-score">{stats.score}</strong>
          </div>
        </div>

        <div className="completion-stats">
          {secondaryStats.map((stat) => (
            <div className="completion-stat" key={stat.label}>
              <span>{stat.label}</span>
              <strong data-testid={stat.testId}>{stat.value}</strong>
            </div>
          ))}
        </div>

        <div className="completion-actions">
          <button type="button" className="button button-primary" onClick={onRestart} data-testid="restart-button">
            {isMastery ? t("completion.trainAgain") : t("completion.playAgain")}
          </button>
          <button type="button" className="button button-ghost" onClick={onSelectMap} data-testid="change-map-button">
            {t("completion.changeMap")}
          </button>
        </div>
        <p className="completion-footnote">{t("completion.footnote")}</p>
      </section>
    </main>
  );
}
