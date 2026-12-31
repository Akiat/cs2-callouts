import { useState } from "react";
import { DEFAULT_MAP_ID, maps as baseMaps, radarUrl } from "../data/maps";
import { applyRepereMode, REPERE_CALLOUTS } from "../data/repere";
import { masteryProgress } from "../domain/mastery";
import { getMapRecords, type MapBoardTone, type PersistedState, type QuestionCount } from "../domain/persistence";
import type { MasteryOrder, TrainingMode } from "../domain/types";
import { useI18n } from "../i18n";
import "./MapSelect.css";

interface MapSelectProps {
  mode: TrainingMode;
  order: MasteryOrder;
  persisted: PersistedState;
  mapBoard: MapBoardTone;
  onModeChange: (mode: TrainingMode) => void;
  onOrderChange: (order: MasteryOrder) => void;
  onMapBoardChange: (tone: MapBoardTone) => void;
  onQuestionCountChange: (mode: "classic" | "reverse", count: QuestionCount) => void;
  onRepereChange: (enabled: boolean) => void;
  onSelectMap: (mapId: string) => void;
}

const MODE_OPTIONS: Array<{ id: TrainingMode; index: string }> = [
  { id: "classic", index: "01" },
  { id: "reverse", index: "02" },
  { id: "mastery", index: "03" },
  { id: "explore", index: "04" },
];

const ORDER_OPTIONS: Array<{ id: MasteryOrder; labelKey: string; hintKey: string }> = [
  { id: "mixed", labelKey: "select.order.mixed", hintKey: "select.order.mixedHint" },
  { id: "sequential", labelKey: "select.order.sequential", hintKey: "select.order.sequentialHint" },
];

export function MapSelect({
  mode,
  order,
  persisted,
  mapBoard,
  onModeChange,
  onOrderChange,
  onMapBoardChange,
  onQuestionCountChange,
  onRepereChange,
  onSelectMap,
}: MapSelectProps) {
  const { t } = useI18n();
  const { repere } = persisted.settings;
  const maps = baseMaps.map((map) => applyRepereMode(map, repere));
  const active = persisted.activeMastery;
  const activeMap = active ? maps.find((map) => map.id === active.mapId) : undefined;
  const activeProgress =
    active && activeMap
      ? masteryProgress(activeMap, "both", new Set(active.masteredKeys))
      : null;
  const [previewId, setPreviewId] = useState(
    () => persisted.settings.lastMapId ?? active?.mapId ?? DEFAULT_MAP_ID,
  );
  const previewMap = maps.find((map) => map.id === previewId) ?? maps[0];
  const totalCallouts = maps.reduce((total, map) => total + map.callouts.length, 0);
  const roundCount =
    mode === "classic"
      ? persisted.settings.classicCount
      : mode === "reverse"
        ? persisted.settings.reverseCount
        : null;
  const defaultCount = mode === "classic" ? 10 : 40;

  return (
    <main className="select-screen">
      <section className="select-intro">
        <div className="select-kicker">
          {t("select.kicker", { maps: maps.length, zones: totalCallouts })}
        </div>
        <h1>
          {t("select.title1")}{" "}
          <span>{t("select.title2")}</span>
        </h1>
        <p className="select-lede">{t("select.lede")}</p>
        <div className="map-tone-row">
          <span className="map-tone-label">{t("select.mapBackground")}</span>
          <button
            type="button"
            className="tone-toggle"
            role="switch"
            aria-checked={mapBoard === "light"}
            onClick={() => onMapBoardChange(mapBoard === "light" ? "dark" : "light")}
            data-testid="map-tone-toggle"
          >
            <span className="tone-track" aria-hidden="true">
              <span className="tone-thumb" />
            </span>
            <span>{mapBoard === "light" ? t("select.mapToneLight") : t("select.mapToneDark")}</span>
          </button>
        </div>
        <div className="map-preview">
          <div className="map-preview-head">
            <span>{t("select.preview")}</span>
            <strong>{previewMap.displayName}</strong>
            <span>{t("select.previewCount", { count: previewMap.callouts.length })}</span>
          </div>
          <div className="map-preview-frame">
            <img src={radarUrl(previewMap)} alt={t("radar.imageAlt", { map: previewMap.displayName })} draggable={false} />
          </div>
          <div className="preview-corner preview-corner-tl" />
          <div className="preview-corner preview-corner-tr" />
          <div className="preview-corner preview-corner-bl" />
          <div className="preview-corner preview-corner-br" />
        </div>
      </section>

      <section className="select-controls">
        <section className="mode-section" aria-labelledby="mode-heading">
          <div className="section-heading">
            <h2 id="mode-heading">{t("select.trainingMode")}</h2>
            <span>{t("select.switchHint")}</span>
          </div>
          <div className="mode-grid">
            {MODE_OPTIONS.map((option) => {
              const selected = option.id === mode;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`mode-card${selected ? " is-selected" : ""}`}
                  aria-pressed={selected}
                  onClick={() => onModeChange(option.id)}
                  data-testid={`mode-option-${option.id}`}
                >
                  <span className="mode-index">{option.index}</span>
                  <span className="mode-card-body">
                    <span className="mode-card-top">
                      <strong>{t(`mode.${option.id}`)}</strong>
                      <span className="mode-tag">{t(`select.mode.${option.id}.tag`)}</span>
                    </span>
                    <span className="mode-description">{t(`select.mode.${option.id}.desc`)}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {(mode === "classic" || mode === "reverse") && roundCount !== null && (
            <div className="round-count-box">
              <div className="direction-copy">
                <span className="direction-title">{t("select.questionsPerRound")}</span>
                <span className="direction-note">{t("select.questionsNote")}</span>
              </div>
              <div className="round-count-controls">
                <label className="round-count-input">
                  <span>{t("select.questions")}</span>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    step={1}
                    value={roundCount === "all" ? "" : roundCount}
                    placeholder={t("select.allPlaceholder")}
                    disabled={roundCount === "all"}
                    onChange={(event) => {
                      const value = event.target.valueAsNumber;
                      if (Number.isFinite(value) && value >= 1) {
                        onQuestionCountChange(mode, Math.min(999, Math.floor(value)));
                      }
                    }}
                    data-testid="question-count"
                  />
                </label>
                <label className="round-count-all">
                  <input
                    type="checkbox"
                    checked={roundCount === "all"}
                    onChange={(event) =>
                      onQuestionCountChange(mode, event.target.checked ? "all" : defaultCount)
                    }
                    data-testid="question-count-all"
                  />
                  <span>{t("select.allCallouts")}</span>
                </label>
              </div>
            </div>
          )}

          {mode === "mastery" && (
            <div className="mastery-order-box">
              <div className="direction-copy">
                <span className="direction-title">{t("select.masteryOrder")}</span>
                <span className="direction-note">
                  {t(
                    ORDER_OPTIONS.find((option) => option.id === order)?.hintKey ??
                      "select.order.mixedHint",
                  )}
                </span>
              </div>
              <div className="segmented" role="group" aria-label={t("select.masteryOrder")}>
                {ORDER_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={option.id === order ? "is-active" : ""}
                    aria-pressed={option.id === order}
                    onClick={() => onOrderChange(option.id)}
                    data-testid={`mastery-order-${option.id}`}
                  >
                    {t(option.labelKey)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {active && activeMap && activeProgress && (
            <div className="resume-banner">
              <div>
                <strong>{t("select.masteryInProgress", { map: activeMap.displayName })}</strong>
                <span>
                  {t("select.masteryProgress", {
                    mastered: activeProgress.masteredCallouts,
                    total: activeProgress.totalCallouts,
                    units: activeProgress.masteredUnits,
                    totalUnits: activeProgress.totalUnits,
                  })}
                </span>
              </div>
              <button type="button" onClick={() => onSelectMap(active.mapId)}>
                {t("select.resume")}
              </button>
            </div>
          )}
        </section>

        <section className="map-section" aria-labelledby="map-heading">
          <div className="section-heading">
            <h2 id="map-heading">{t("select.mapRotation")}</h2>
            <span>{mode === "mastery" ? t("select.savedSessions") : t("select.selectDrop")}</span>
          </div>
          <div className="callout-set-box">
            <div className="direction-copy">
              <span className="direction-title" id="callout-set-label">{t("select.calloutSet")}</span>
              <span className="direction-note">
                {t(repere ? "select.calloutSet.frProHint" : "select.calloutSet.englishHint")}
              </span>
            </div>
            <div className="segmented" role="group" aria-labelledby="callout-set-label">
              {[false, true].map((enabled) => (
                <button
                  key={String(enabled)}
                  type="button"
                  className={enabled === repere ? "is-active" : ""}
                  aria-pressed={enabled === repere}
                  onClick={() => onRepereChange(enabled)}
                  data-testid={enabled ? "callout-set-fr-pro" : "callout-set-english"}
                >
                  {t(enabled ? "header.repere" : "select.calloutSet.english")}
                </button>
              ))}
            </div>
          </div>
          <div className="map-grid">
            {maps.map((map, index) => {
              const records = getMapRecords(persisted, map.id);
              const masteryRecord = records.mastery;
              const saved = active?.mapId === map.id;
              const savedProgress = saved
                ? masteryProgress(map, "both", new Set(active.masteredKeys))
                : null;
              return (
                <button
                  key={map.id}
                  type="button"
                  className={`map-card${saved ? " has-save" : ""}${map.id === previewMap.id ? " is-current" : ""}`}
                  onClick={() => onSelectMap(map.id)}
                  onMouseEnter={() => setPreviewId(map.id)}
                  onFocus={() => setPreviewId(map.id)}
                  data-testid={`map-${map.id}`}
                >
                  <span className="map-index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="map-card-content">
                    <span className="map-name">{map.displayName}</span>
                    {saved && savedProgress ? (
                      <span className="resume-pill">
                        {t("select.resumePill", {
                          done: savedProgress.masteredCallouts,
                          total: savedProgress.totalCallouts,
                        })}
                      </span>
                    ) : masteryRecord.completions > 0 ? (
                      <span className="map-card-meta">
                        {t("select.masteryCompletions", {
                          count: masteryRecord.completions,
                          pct: Math.round((masteryRecord.bestAccuracy ?? 0) * 100),
                        })}
                      </span>
                    ) : null}
                  </span>
                  <span className="map-count">
                    {repere && !REPERE_CALLOUTS[map.id] && (
                      <span className="map-english-only">{t("select.calloutSet.englishOnly")}</span>
                    )}
                    {t("select.zones", { count: map.callouts.length })}
                  </span>
                  <span className="map-arrow" aria-hidden="true">
                    ↗
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <footer className="select-footer">
          <span>{t("select.footerAssets")}</span>
        </footer>
      </section>
    </main>
  );
}
