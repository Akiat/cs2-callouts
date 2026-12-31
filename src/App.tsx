import { useEffect, useRef, useState } from "react";
import type { CompleteSummary, ExploreState, FixedSession, View } from "./app/types";
import { CompletionScreen } from "./components/CompletionScreen";
import { MapSelect } from "./components/MapSelect";
import { RecordsScreen } from "./components/RecordsScreen";
import { TrainingScreen } from "./components/TrainingScreen";
import { DEFAULT_MAP_ID, getMapById, maps } from "./data/maps";
import { applyRepereMode } from "./data/repere";
import { findCalloutsAtPoint } from "./domain/geometry";
import {
  ensureMasteryQuestion,
  masteryProgress,
  selectMasteryQuestion,
  unitKey,
} from "./domain/mastery";
import {
  browserStorage,
  createEmptyMasterySnapshot,
  loadState,
  recordMasteryCompletion,
  recordSessionResult,
  saveState,
  type PersistedSettings,
  type PersistedState,
  type ThemeMode,
} from "./domain/persistence";
import { CLASSIC_ROUND_SIZE, REVERSE_ROUND_SIZE, generateFixedRound } from "./domain/rounds";
import { createStats } from "./domain/scoring";
import { evaluateAnswer } from "./domain/session";
import type { Answer, Direction, MapDef, Point, TrainingMode } from "./domain/types";
import "./styles/app.css";
import "./styles/theme-dark.css";
import { LanguageContext, translate, type Language } from "./i18n";

const MODE_TABS: TrainingMode[] = ["classic", "reverse", "mastery", "explore"];

export default function App() {
  const [persisted, setPersisted] = useState<PersistedState>(() => loadState(browserStorage()));
  const [view, setView] = useState<View>("select");
  const language: Language = persisted.settings.language;
  const theme: ThemeMode = persisted.settings.theme;
  const nextTheme: ThemeMode = theme === "dark" ? "light" : "dark";
  const [mode, setMode] = useState<TrainingMode>(() => persisted.settings.lastMode);
  const [fixed, setFixed] = useState<FixedSession | null>(null);
  const [explore, setExplore] = useState<ExploreState | null>(null);
  const [summary, setSummary] = useState<CompleteSummary | null>(null);
  const [nextLocked, setNextLocked] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const lockTimer = useRef<number | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    saveState(persisted, browserStorage());
  }, [persisted]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    document.documentElement.dataset.theme = persisted.settings.theme;
  }, [persisted.settings.theme]);

  useEffect(() => {
    document.documentElement.dataset.mapBoard = persisted.settings.mapBoard;
  }, [persisted.settings.mapBoard]);

  useEffect(() => {
    return () => {
      if (lockTimer.current !== null) window.clearTimeout(lockTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    function handlePointer(event: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (view !== "training" || mode === "explore") return;
    const timer = window.setInterval(() => {
      if (mode === "mastery") {
        setPersisted((prev) =>
          prev.activeMastery
            ? {
                ...prev,
                activeMastery: {
                  ...prev.activeMastery,
                  stats: {
                    ...prev.activeMastery.stats,
                    elapsedMs: prev.activeMastery.stats.elapsedMs + 1000,
                  },
                },
              }
            : prev,
        );
      } else {
        setFixed((prev) =>
          prev ? { ...prev, stats: { ...prev.stats, elapsedMs: prev.stats.elapsedMs + 1000 } } : prev,
        );
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [view, mode]);

  function updateSettings(patch: Partial<PersistedSettings>) {
    setPersisted((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }

  function handleThemeChange(nextMode: ThemeMode) {
    updateSettings({ theme: nextMode, mapBoard: nextMode });
  }

  function resolveMap(
    mapId: string,
    repere: boolean = persisted.settings.repere,
  ): MapDef | undefined {
    const base = getMapById(mapId);
    return base ? applyRepereMode(base, repere) : undefined;
  }

  function handleRepereChange(enabled: boolean) {
    setPersisted((prev) => {
      const active = prev.activeMastery;
      const masteryMap = active ? resolveMap(active.mapId, enabled) : undefined;
      return {
        ...prev,
        settings: { ...prev.settings, repere: enabled },
        activeMastery:
          active && masteryMap
            ? ensureMasteryQuestion(active, masteryMap, prev.settings.masteryOrder)
            : active,
      };
    });

    if (fixed && resolveMap(fixed.mapId, enabled) !== resolveMap(fixed.mapId)) {
      startMode(fixed.mode, fixed.mapId, enabled);
      return;
    }

    setExplore((prev) => {
      const map = prev ? resolveMap(prev.mapId, enabled) : undefined;
      if (!prev || !map) return prev;
      const names = new Map(map.callouts.map((callout) => [callout.id, callout.name]));
      const primary = prev.result ? findCalloutsAtPoint(map, prev.result.point)[0] ?? null : null;
      return {
        ...prev,
        result: prev.result
          ? { ...prev.result, primaryId: primary?.id ?? null, label: primary?.name ?? null }
          : null,
        history: prev.history.flatMap((entry) => {
          const name = names.get(entry.id);
          return name ? [{ ...entry, name }] : [];
        }),
      };
    });
  }

  function clearLockTimer() {
    if (lockTimer.current !== null) {
      window.clearTimeout(lockTimer.current);
      lockTimer.current = null;
    }
  }

  function lockNextForMoment() {
    clearLockTimer();
    setNextLocked(true);
    lockTimer.current = window.setTimeout(() => {
      setNextLocked(false);
      lockTimer.current = null;
    }, 1500);
  }

  function startMode(
    nextMode: TrainingMode,
    mapId: string,
    repere: boolean = persisted.settings.repere,
  ) {
    const map = resolveMap(mapId, repere) ?? applyRepereMode(maps[0], repere);
    const existing = persisted.activeMastery;
    const resumeMastery = nextMode === "mastery" && existing !== null && existing.mapId === map.id;

    setMenuOpen(false);
    setMode(nextMode);
    setSummary(null);
    setNextLocked(false);
    clearLockTimer();

    setPersisted((prev) => {
      const settings: PersistedSettings = {
        ...prev.settings,
        lastMapId: map.id,
        lastMode: nextMode,
        lastDirection: "both",
      };
      if (nextMode === "mastery" && !resumeMastery) {
        const first = selectMasteryQuestion(
          map,
          "both",
          new Set(),
          null,
          Math.random,
          prev.settings.masteryOrder,
        );
        return {
          ...prev,
          settings,
          activeMastery: createEmptyMasterySnapshot(map.id, first),
        };
      }
      if (nextMode === "mastery" && prev.activeMastery) {
        return {
          ...prev,
          settings,
          activeMastery: ensureMasteryQuestion(
            prev.activeMastery,
            map,
            prev.settings.masteryOrder,
          ),
        };
      }
      return { ...prev, settings };
    });

    if (nextMode === "mastery") {
      setFixed(null);
      setExplore(null);
      setView("training");
      return;
    }

    if (nextMode === "explore") {
      setFixed(null);
      setExplore({ mapId: map.id, result: null, history: [] });
      setView("training");
      return;
    }

    const roundDirection: Direction = nextMode === "classic" ? "callout-to-zone" : "zone-to-callout";
    const configuredCount =
      nextMode === "classic" ? persisted.settings.classicCount : persisted.settings.reverseCount;
    const roundSize =
      configuredCount === "all"
        ? map.callouts.length
        : configuredCount ??
          (nextMode === "classic" ? CLASSIC_ROUND_SIZE : REVERSE_ROUND_SIZE);
    setFixed({
      mode: nextMode,
      mapId: map.id,
      questions: generateFixedRound(map, roundDirection, roundSize),
      index: 0,
      stats: createStats(),
      phase: "question",
      lastEvaluation: null,
    });
    setExplore(null);
    setView("training");
  }

  function answerFixed(answer: Answer) {
    if (!fixed || fixed.phase !== "question") return;
    const map = resolveMap(fixed.mapId);
    const current = fixed.questions[fixed.index];
    if (!map || !current) return;
    const result = evaluateAnswer(
      map,
      current,
      answer,
      fixed.stats,
      persisted.settings.repere,
    );
    setFixed({
      ...fixed,
      stats: result.stats,
      phase: "feedback",
      lastEvaluation: result.evaluation,
    });
    if (fixed.mode === "classic" && !result.evaluation.correct && answer.kind !== "skipped") {
      lockNextForMoment();
    }
  }

  function nextFixed() {
    if (!fixed || fixed.phase !== "feedback" || nextLocked) return;
    const nextIndex = fixed.index + 1;
    if (nextIndex >= fixed.questions.length) {
      setPersisted((prev) => recordSessionResult(prev, fixed.mapId, fixed.mode, fixed.stats));
      setSummary({
        mode: fixed.mode,
        mapId: fixed.mapId,
        stats: fixed.stats,
      });
      setFixed(null);
      setView("complete");
      return;
    }
    setNextLocked(false);
    setFixed({ ...fixed, index: nextIndex, phase: "question", lastEvaluation: null });
  }

  function answerMastery(answer: Answer) {
    const current = persisted.activeMastery;
    if (!current || current.phase !== "question" || !current.currentQuestion) return;
    const map = resolveMap(current.mapId);
    if (!map) return;
    const question = current.currentQuestion;
    const result = evaluateAnswer(
      map,
      question,
      answer,
      current.stats,
      persisted.settings.repere,
    );
    const key = unitKey(question);
    const masteredKeys =
      result.evaluation.correct && !current.masteredKeys.includes(key)
        ? [...current.masteredKeys, key]
        : current.masteredKeys;
    const snapshot = {
      ...current,
      stats: result.stats,
      masteredKeys,
      lastUnitKey: key,
      phase: "feedback" as const,
      lastEvaluation: result.evaluation,
    };
    setPersisted((prev) => ({ ...prev, activeMastery: snapshot }));
  }

  function nextMastery() {
    const current = persisted.activeMastery;
    if (!current || current.phase !== "feedback") return;
    const map = resolveMap(current.mapId);
    if (!map) return;
    const mastered = new Set(current.masteredKeys);
    const nextQuestion = selectMasteryQuestion(
      map,
      "both",
      mastered,
      current.lastUnitKey,
      Math.random,
      persisted.settings.masteryOrder,
    );
    if (nextQuestion) {
      setPersisted((prev) => ({
        ...prev,
        activeMastery: {
          ...current,
          phase: "question",
          lastEvaluation: null,
          currentQuestion: nextQuestion,
        },
      }));
      return;
    }

    const progress = masteryProgress(map, "both", mastered);
    const finalStats = current.stats;
    setPersisted((prev) =>
      recordMasteryCompletion(prev, {
        mapId: current.mapId,
        masteredKeys: current.masteredKeys,
        stats: finalStats,
      }),
    );
    setSummary({
      mode: "mastery",
      mapId: current.mapId,
      stats: finalStats,
      mastery: progress,
    });
    setFixed(null);
    setExplore(null);
    setView("complete");
  }

  function explorePoint(point: Point) {
    setExplore((prev) => {
      if (!prev) return prev;
      const map = resolveMap(prev.mapId);
      if (!map) return prev;
      const primary = findCalloutsAtPoint(map, point)[0] ?? null;
      const history = primary
        ? [{ id: primary.id, name: primary.name }, ...prev.history.filter((entry) => entry.id !== primary.id)].slice(0, 5)
        : prev.history;
      return {
        ...prev,
        result: {
          point,
          primaryId: primary?.id ?? null,
          label: primary?.name ?? null,
        },
        history,
      };
    });
  }

  function exploreClear() {
    setExplore((prev) => (prev ? { ...prev, result: null } : prev));
  }

  function resetSession() {
    if (view !== "training") return;
    setNextLocked(false);
    clearLockTimer();

    if (mode === "mastery") {
      const current = persisted.activeMastery;
      if (!current) return;
      const map = resolveMap(current.mapId);
      if (!map) return;
      if (!window.confirm(translate(language, "training.resetMasteryConfirm"))) return;
      const first = selectMasteryQuestion(
        map,
        "both",
        new Set(),
        null,
        Math.random,
        persisted.settings.masteryOrder,
      );
      setPersisted((prev) => ({
        ...prev,
        activeMastery: createEmptyMasterySnapshot(current.mapId, first),
      }));
      return;
    }

    if (mode === "explore") {
      setExplore((prev) => (prev ? { ...prev, result: null, history: [] } : prev));
      return;
    }

    if (fixed) {
      startMode(fixed.mode, fixed.mapId);
    }
  }

  function goSelect() {
    setMenuOpen(false);
    setView("select");
    setSummary(null);
    setFixed(null);
    setExplore(null);
    setNextLocked(false);
    clearLockTimer();
  }

  function goRecords() {
    setMenuOpen(false);
    setView("records");
    setSummary(null);
    setFixed(null);
    setExplore(null);
    setNextLocked(false);
    clearLockTimer();
  }

  function handleModeChange(nextMode: TrainingMode) {
    setMode(nextMode);
    updateSettings({ lastMode: nextMode });
  }

  function handleSelectMap(mapId: string) {
    startMode(mode, mapId);
  }

  function handleHeaderMapChange(mapId: string) {
    if (mapId === currentMapId) return;
    if (view === "complete" && summary) {
      startMode(summary.mode, mapId);
      return;
    }
    if (view === "training") {
      startMode(mode, mapId);
    }
  }

  function handleModeTab(nextMode: TrainingMode) {
    setMenuOpen(false);
    if (view === "select") {
      handleModeChange(nextMode);
      return;
    }
    if (view === "records") {
      handleModeChange(nextMode);
      setView("select");
      return;
    }
    if (view === "training" && nextMode === mode) return;
    const currentMapId =
      summary?.mapId ??
      fixed?.mapId ??
      (mode === "mastery" ? persisted.activeMastery?.mapId : undefined) ??
      explore?.mapId ??
      persisted.settings.lastMapId ??
      DEFAULT_MAP_ID;
    startMode(nextMode, currentMapId);
  }

  const currentMapId =
    view === "complete" && summary
      ? summary.mapId
      : fixed?.mapId ??
        (mode === "mastery" ? persisted.activeMastery?.mapId : undefined) ??
        explore?.mapId ??
        persisted.settings.lastMapId ??
        DEFAULT_MAP_ID;
  const currentMap =
    resolveMap(currentMapId) ?? applyRepereMode(maps[0], persisted.settings.repere);
  const trainingReady = view === "training" && (mode === "explore" ? explore !== null : mode === "mastery" ? persisted.activeMastery !== null : fixed !== null);
  const mobileTitle =
    view === "records"
      ? translate(language, "records.title")
      : view === "select"
        ? "CS2 Callouts"
        : currentMap.displayName;

  return (
    <LanguageContext.Provider value={language}>
      <div className="app-shell">
        <header className="app-header" ref={headerRef}>
          <button type="button" className="brand-button" onClick={goSelect} aria-label={translate(language, "header.home")}>
            <span className="brand-mark" aria-hidden="true">
              <span />
            </span>
            <span className="brand-copy">
              <strong>CS2 Callouts</strong>
            </span>
          </button>

          {(view === "training" || (view === "complete" && summary)) && (
            <label className="header-map-select">
              <span className="sr-only">{translate(language, "header.map")}</span>
              <select
                value={currentMapId}
                onChange={(event) => handleHeaderMapChange(event.target.value)}
                aria-label={translate(language, "header.map")}
                data-testid="map-select"
              >
                {maps.map((map) => (
                  <option key={map.id} value={map.id}>
                    {map.displayName}
                  </option>
                ))}
              </select>
            </label>
          )}

          <nav className="mode-tabs" aria-label={translate(language, "select.trainingMode")}>
            {MODE_TABS.map((id) => (
              <button
                key={id}
                type="button"
                className={id === mode ? "is-active" : ""}
                aria-current={id === mode ? "page" : undefined}
                onClick={() => handleModeTab(id)}
                data-testid={`tab-${id}`}
              >
                {translate(language, `mode.${id}`)}
              </button>
            ))}
          </nav>

          <div className="header-actions">
            {view !== "select" && (
              <button
                type="button"
                className="header-back repere-toggle"
                role="switch"
                aria-checked={persisted.settings.repere}
                title={translate(language, "header.repereHint")}
                onClick={() => handleRepereChange(!persisted.settings.repere)}
                data-testid="repere-toggle"
              >
                <span>{translate(language, "header.repere")}</span>
                <span className="repere-track" aria-hidden="true">
                  <span className="repere-thumb" />
                </span>
              </button>
            )}
            <button
              type="button"
              className={`header-back header-records${view === "records" ? " is-active" : ""}`}
              onClick={goRecords}
              aria-current={view === "records" ? "page" : undefined}
              data-testid="nav-records"
            >
              {translate(language, "header.records")}
            </button>
            <button
              type="button"
              className="header-back theme-toggle"
              onClick={() => handleThemeChange(nextTheme)}
              aria-label={translate(language, nextTheme === "dark" ? "header.themeDark" : "header.themeLight")}
              title={translate(language, nextTheme === "dark" ? "header.themeDark" : "header.themeLight")}
              data-testid="theme-toggle"
            >
              {theme === "light" ? (
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5Z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <circle cx="12" cy="12" r="4.2" />
                  <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" />
                </svg>
              )}
            </button>
            <button
              type="button"
              className="header-back language-toggle"
              onClick={() => updateSettings({ language: language === "fr" ? "en" : "fr" })}
              aria-label={translate(language, "header.language")}
              data-testid="language-toggle"
            >
              {language === "fr" ? "EN" : "FR"}
            </button>
            {view !== "select" && (
              <button type="button" className="header-back header-maps" onClick={goSelect}>
                {translate(language, "header.mapsModes")}
              </button>
            )}
          </div>

          <div className="mobile-bar">
            {view !== "select" ? (
              <button
                type="button"
                className="mobile-back"
                onClick={goSelect}
                aria-label={translate(language, "header.back")}
                data-testid="mobile-back"
              >
                ‹
              </button>
            ) : (
              <span className="brand-mark mobile-brand-mark" aria-hidden="true" />
            )}
            <span className="mobile-title">{mobileTitle}</span>
            <button
              type="button"
              className="mobile-menu-toggle"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-label={translate(language, "header.menu")}
              data-testid="mobile-menu-toggle"
            >
              ☰
            </button>
          </div>

          {menuOpen && (
            <div className="mobile-menu" role="menu" data-testid="mobile-menu">
              <div className="mobile-menu-section">
                <span className="mobile-menu-label">{translate(language, "select.trainingMode")}</span>
                {MODE_TABS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={id === mode}
                    className={id === mode ? "is-active" : ""}
                    onClick={() => handleModeTab(id)}
                    data-testid={`mobile-tab-${id}`}
                  >
                    {translate(language, `mode.${id}`)}
                  </button>
                ))}
              </div>
              <div className="mobile-menu-divider" />
              <button type="button" role="menuitem" onClick={goRecords} data-testid="mobile-nav-records">
                {translate(language, "header.records")}
              </button>
              {view !== "select" && (
                <button
                  type="button"
                  className="mobile-repere-toggle"
                  role="menuitemcheckbox"
                  aria-checked={persisted.settings.repere}
                  onClick={() => {
                    handleRepereChange(!persisted.settings.repere);
                    setMenuOpen(false);
                  }}
                  data-testid="mobile-repere-toggle"
                >
                  <span>{translate(language, "header.repere")}</span>
                  <span className="repere-track" aria-hidden="true">
                    <span className="repere-thumb" />
                  </span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  updateSettings({ language: language === "fr" ? "en" : "fr" });
                  setMenuOpen(false);
                }}
                data-testid="mobile-language-toggle"
              >
                {translate(language, "header.language")} · {language === "fr" ? "EN" : "FR"}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  handleThemeChange(nextTheme);
                  setMenuOpen(false);
                }}
                data-testid="mobile-theme-toggle"
              >
                {translate(language, nextTheme === "dark" ? "header.themeDark" : "header.themeLight")}
              </button>
              {view !== "select" && (
                <button type="button" role="menuitem" onClick={goSelect}>
                  {translate(language, "header.mapsModes")}
                </button>
              )}
            </div>
          )}
        </header>

        {view === "select" && (
          <MapSelect
            mode={mode}
            order={persisted.settings.masteryOrder}
            persisted={persisted}
            mapBoard={persisted.settings.mapBoard}
            onModeChange={handleModeChange}
            onOrderChange={(masteryOrder) => updateSettings({ masteryOrder })}
            onMapBoardChange={(mapBoard) => updateSettings({ mapBoard })}
            onQuestionCountChange={(targetMode, count) =>
              updateSettings(
                targetMode === "classic" ? { classicCount: count } : { reverseCount: count },
              )
            }
            onRepereChange={handleRepereChange}
            onSelectMap={handleSelectMap}
          />
        )}

        {view === "records" && <RecordsScreen persisted={persisted} />}

        {view === "training" && trainingReady && (
          <TrainingScreen
            mode={mode}
            map={currentMap}
            persisted={persisted}
            fixed={fixed}
            explore={explore}
            nextLocked={nextLocked}
            repere={persisted.settings.repere}
            autoAdvance={persisted.settings.autoAdvance}
            onAutoAdvanceChange={(autoAdvance) => updateSettings({ autoAdvance })}
            onFixedAnswer={answerFixed}
            onFixedNext={nextFixed}
            onMasteryAnswer={answerMastery}
            onMasteryNext={nextMastery}
            onExplorePoint={explorePoint}
            onExploreClear={exploreClear}
            onReset={resetSession}
          />
        )}

        {view === "training" && !trainingReady && (
          <main className="fallback-screen">
            <p>{translate(language, "fallback.preparing")}</p>
            <button type="button" className="button button-primary" onClick={goSelect}>
              {translate(language, "fallback.back")}
            </button>
          </main>
        )}

        {view === "complete" && summary && (
          <CompletionScreen
            summary={summary}
            map={getMapById(summary.mapId) ?? maps[0]}
            onRestart={() => startMode(summary.mode, summary.mapId)}
            onSelectMap={goSelect}
          />
        )}
      </div>
    </LanguageContext.Provider>
  );
}
