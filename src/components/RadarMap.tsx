import { useMemo, useState, type MouseEvent } from "react";
import {
  findCalloutsAtPoint,
  isInsideMap,
  zoneBounds,
  zoneCenter,
  zonePolygons,
} from "../domain/geometry";
import type { Callout, MapDef, Point } from "../domain/types";
import { radarUrl } from "../data/maps";
import "./RadarMap.css";
import { useI18n } from "../i18n";

export interface ExploreResult {
  point: Point;
  primaryId: string | null;
  label: string | null;
}

interface RadarMapProps {
  map: MapDef;
  interactive?: boolean;
  hoverEnabled?: boolean;
  targetId?: string | null;
  targetKind?: "target" | "correct";
  revealLabel?: string | null;
  answerPoint?: Point | null;
  answerCorrect?: boolean | null;
  showTargetCenter?: boolean;
  exploreResult?: ExploreResult | null;
  showHoverLabel?: boolean;
  onPoint?: (point: Point) => void;
}

function polygonPoints(callout: Callout): string {
  return zonePolygons(callout.zone)
    .flatMap((polygon) => polygon.map((point) => `${point.x},${point.y}`))
    .join(" ");
}

function polygonElements(callout: Callout, className: string, keyPrefix: string) {
  return zonePolygons(callout.zone).map((polygon, index) => (
    <polygon
      key={`${keyPrefix}-${callout.id}-${index}`}
      className={className}
      points={polygon.map((point) => `${point.x},${point.y}`).join(" ")}
      vectorEffect="non-scaling-stroke"
    />
  ));
}

function labelPosition(callout: Callout) {
  const bounds = zoneBounds(callout.zone);
  const left = Math.min(86, Math.max(14, bounds.centerX));
  const placeBelow = bounds.top < 7;
  return {
    left: `${left}%`,
    top: `${placeBelow ? Math.min(94, bounds.bottom + 1.2) : Math.max(7, bounds.top - 1.2)}%`,
    below: placeBelow,
  };
}

export function RadarMap({
  map,
  interactive = false,
  hoverEnabled = false,
  targetId = null,
  targetKind = "target",
  revealLabel = null,
  answerPoint = null,
  answerCorrect = null,
  showTargetCenter = false,
  exploreResult = null,
  showHoverLabel = false,
  onPoint,
}: RadarMapProps) {
  const { t } = useI18n();
  const [hoveredIds, setHoveredIds] = useState<string[]>([]);

  const byId = useMemo(() => {
    const result = new Map<string, Callout>();
    for (const callout of map.callouts) result.set(callout.id, callout);
    return result;
  }, [map]);

  const target = targetId ? byId.get(targetId) ?? null : null;
  const clickedCallout = answerPoint ? findCalloutsAtPoint(map, answerPoint)[0] ?? null : null;
  const hoveredCallouts = hoveredIds
    .map((id) => byId.get(id))
    .filter((callout): callout is Callout => Boolean(callout));
  const hoveredPrimary = hoveredCallouts[0] ?? null;
  const primaryExplore = exploreResult?.primaryId
    ? byId.get(exploreResult.primaryId) ?? null
    : null;

  function pointFromEvent(event: MouseEvent<HTMLDivElement>): Point | null {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const point = {
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100,
    };
    return isInsideMap(point) ? point : null;
  }

  function handleMove(event: MouseEvent<HTMLDivElement>) {
    if (!hoverEnabled) return;
    const point = pointFromEvent(event);
    setHoveredIds(point ? findCalloutsAtPoint(map, point).map((callout) => callout.id) : []);
  }

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    if (!interactive || !onPoint) return;
    const point = pointFromEvent(event);
    if (point) onPoint(point);
  }

  const targetCenter = target ? zoneCenter(target.zone) : null;
  const correctTarget = targetKind === "correct" && target;
  const targetClass = correctTarget ? "zone-poly zone-correct" : "zone-poly zone-target";

  return (
    <div
      className={`radar-map${interactive ? " is-interactive" : ""}`}
      onClick={handleClick}
      onMouseMove={handleMove}
      onMouseLeave={() => setHoveredIds([])}
      role={interactive ? "application" : "img"}
      aria-label={
        interactive
          ? t("radar.ariaInteractive", { map: map.displayName })
          : t("radar.aria", { map: map.displayName })
      }
      tabIndex={interactive ? 0 : undefined}
      data-testid="radar-map"
    >
      <img
        className="radar-image"
        src={radarUrl(map)}
        alt=""
        draggable={false}
        decoding="async"
      />

      <svg
        className="radar-svg"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {primaryExplore && polygonElements(primaryExplore, "zone-poly zone-explore", "explore")}

        {clickedCallout &&
          clickedCallout.id !== targetId &&
          zonePolygons(clickedCallout.zone).map((polygon, index) => (
            <polygon
              key={`clicked-${clickedCallout.id}-${index}`}
              className={`zone-poly zone-clicked ${answerCorrect === false ? "is-miss" : "is-good"}`}
              points={polygon.map((point) => `${point.x},${point.y}`).join(" ")}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        {target && polygonElements(target, targetClass, "target")}
        {hoverEnabled &&
          hoveredCallouts
            .filter((callout) => callout.id !== targetId)
            .flatMap((callout, index) =>
              zonePolygons(callout.zone).map((polygon, polygonIndex) => (
                <polygon
                  key={`hover-${callout.id}-${polygonIndex}`}
                  className={index === 0 ? "zone-poly zone-hover" : "zone-poly zone-hover-secondary"}
                  points={polygon.map((point) => `${point.x},${point.y}`).join(" ")}
                  vectorEffect="non-scaling-stroke"
                />
              )),
            )}

        {answerPoint && targetCenter && answerCorrect === false && (
          <line
            className="distance-line"
            x1={answerPoint.x}
            y1={answerPoint.y}
            x2={targetCenter.x}
            y2={targetCenter.y}
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>

      {primaryExplore && exploreResult?.label && (
        <div className="zone-label zone-label-explore" style={labelStyle(primaryExplore)}>
          {exploreResult.label}
        </div>
      )}

      {showHoverLabel && hoveredPrimary && hoveredPrimary.id !== exploreResult?.primaryId && (
        <div className="zone-label zone-label-hover" style={labelStyle(hoveredPrimary)}>
          {hoveredPrimary.name}
        </div>
      )}

      {target && revealLabel && (
        <div className="zone-label zone-label-correct" style={labelStyle(target)}>
          {revealLabel}
        </div>
      )}

      {answerPoint && (
        <div
          className={`map-dot map-dot-answer ${answerCorrect === false ? "is-miss" : "is-good"}`}
          style={{ left: `${answerPoint.x}%`, top: `${answerPoint.y}%` }}
        />
      )}
      {targetCenter && (showTargetCenter || (answerPoint && answerCorrect === false)) && (
        <div
          className="map-dot map-dot-target"
          style={{ left: `${targetCenter.x}%`, top: `${targetCenter.y}%` }}
        />
      )}
      {exploreResult && !primaryExplore && (
        <div
          className="map-dot map-dot-explore-empty"
          style={{ left: `${exploreResult.point.x}%`, top: `${exploreResult.point.y}%` }}
        />
      )}
    </div>
  );
}

function labelStyle(callout: Callout) {
  const position = labelPosition(callout);
  return {
    left: position.left,
    top: position.top,
    transform: position.below ? "translate(-50%, 0)" : "translate(-50%, -100%)",
  };
}

