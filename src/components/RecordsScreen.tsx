import { maps } from "../data/maps";
import { applyRepereMode } from "../data/repere";
import { getMapRecords, RECORD_MODES, type PersistedState } from "../domain/persistence";
import { formatDuration } from "../domain/scoring";
import { useI18n } from "../i18n";
import "./RecordsScreen.css";

interface RecordsScreenProps {
  persisted: PersistedState;
}

export function RecordsScreen({ persisted }: RecordsScreenProps) {
  const { t } = useI18n();

  return (
    <main className="records-screen">
      <header className="records-intro">
        <div className="records-kicker">{t("records.kicker")}</div>
        <h1>{t("records.title")}</h1>
        <p className="records-lede">{t("records.lede")}</p>
      </header>

      <section className="records-grid" aria-label={t("records.title")}>
        {maps.map((baseMap) => {
          const map = applyRepereMode(baseMap, persisted.settings.repere);
          const records = getMapRecords(persisted, map.id);
          return (
            <article className="record-card" key={map.id} data-testid={`record-card-${map.id}`}>
              <header className="record-card-head">
                <h2>{map.displayName}</h2>
                <span>{t("select.zones", { count: map.callouts.length })}</span>
              </header>
              <div className="record-rows">
                {RECORD_MODES.map((mode) => {
                  const record = records[mode];
                  return (
                    <div className="record-row" key={mode} data-testid={`record-${map.id}-${mode}`}>
                      <div className="record-mode">
                        <strong>{t(`mode.${mode}`)}</strong>
                        <span>
                          {record.completions > 0
                            ? t("records.runs", { count: record.completions })
                            : t("records.noRun")}
                        </span>
                      </div>
                      <div className="record-metric">
                        <span>{t("records.bestScore")}</span>
                        <strong>{record.bestScore ?? "—"}</strong>
                      </div>
                      <div className="record-metric">
                        <span>{t("records.bestAccuracy")}</span>
                        <strong>
                          {record.bestAccuracy === null
                            ? "—"
                            : `${Math.round(record.bestAccuracy * 100)}%`}
                        </strong>
                      </div>
                      <div className="record-metric">
                        <span>{t("records.bestTime")}</span>
                        <strong>
                          {record.bestTimeMs === null ? "—" : formatDuration(record.bestTimeMs)}
                        </strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}
