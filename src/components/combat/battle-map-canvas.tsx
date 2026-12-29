"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import {
  Stage,
  Layer,
  Rect,
  Line,
  Circle,
  Image as KonvaImage,
  Text,
  Group,
  Arrow,
  Label,
  Tag,
} from "react-konva";
import type Konva from "konva";
import {
  aoePoints,
  aoeRadiusCells,
  fogRects,
  gridDistanceFeet,
  snapToGrid,
  tokenVisibleToPlayers,
  type DiagonalRule,
  type Point,
} from "@/lib/battle-map";
import type { BattleToken, FogData, MapAnnotation } from "@/db/schema";
import { useThemeColors } from "@/components/shared/use-theme-colors";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/i18n-provider";

/** Everything the canvas needs to draw, without the database bookkeeping. */
export type CanvasMap = {
  imageUrl: string | null;
  gridSize: number;
  gridCols: number;
  gridRows: number;
  feetPerCell: number;
  diagonalRule: DiagonalRule;
  tokens: BattleToken[];
  annotations: MapAnnotation[];
  fog: FogData | null;
  fogEnabled: boolean;
};

/** Live HP and conditions for a token, looked up from the linked participant. */
export type TokenStatus = {
  hpCurrent: number;
  hpMax: number;
  conditions: string[];
};

/**
 * Decoded token images, shared by every token and every canvas on the page.
 * Twenty goblins with the same portrait decode it once, and a re-render (a
 * drag, a poll) never re-requests it.
 */
const tokenImageCache = new Map<string, HTMLImageElement>();

function useTokenImage(url: string | undefined): HTMLImageElement | null {
  const [, setLoaded] = useState(0);
  useEffect(() => {
    if (!url) return;
    let img = tokenImageCache.get(url);
    if (img?.complete && img.naturalWidth > 0) return;
    if (!img) {
      img = new window.Image();
      img.src = url;
      tokenImageCache.set(url, img);
    }
    const onLoad = () => setLoaded((n) => n + 1);
    img.addEventListener("load", onLoad);
    return () => img.removeEventListener("load", onLoad);
  }, [url]);
  const img = url ? tokenImageCache.get(url) : undefined;
  return img?.complete && img.naturalWidth > 0 ? img : null;
}

/** Scale an image to cover a square, cropping the overflow evenly. */
function coverSquare(img: HTMLImageElement, px: number) {
  const scale = Math.max(px / img.naturalWidth, px / img.naturalHeight);
  const width = img.naturalWidth * scale;
  const height = img.naturalHeight * scale;
  return { width, height, x: (px - width) / 2, y: (px - height) / 2 };
}

/** What a click on the canvas does. */
export type MapTool =
  | "select"
  | "measure"
  | "draw"
  | "arrow"
  | "text"
  | "circle"
  | "cone"
  | "line"
  | "cube"
  | "fog-reveal"
  | "fog-hide";

export default function BattleMapCanvas({
  map,
  statuses,
  tokenImages = {},
  highlightTokenIds,
  draggableTokenIds,
  tool = "select",
  templateSizeFt = 20,
  templateColor = "#f97316",
  brushCells = 3,
  selectedTokenId = null,
  selectedAnnotationId = null,
  onSelectToken,
  onSelectAnnotation,
  onMoveToken,
  onAddAnnotation,
  onMoveAnnotation,
  onPaintFog,
  readOnly = false,
  playerView = false,
  fitWidth = false,
  zoomable = false,
  dmAnnotations,
  trails,
}: {
  map: CanvasMap;
  statuses: Record<string, TokenStatus>;
  /** Art per token id — the token's own image or its combatant's portrait. */
  tokenImages?: Record<string, string>;
  /** Tokens to ring as "caught" — the targets of a selected AoE template. */
  highlightTokenIds?: string[];
  /**
   * Tokens that can be dragged even on a read-only canvas — on the player
   * view, the ones the DM has handed to this player.
   */
  draggableTokenIds?: string[];
  tool?: MapTool;
  /** Size in feet for the next AoE template placed. */
  templateSizeFt?: number;
  templateColor?: string;
  /** Fog brush width, in cells. */
  brushCells?: number;
  selectedTokenId?: string | null;
  selectedAnnotationId?: string | null;
  onSelectToken?: (id: string | null) => void;
  onSelectAnnotation?: (id: string | null) => void;
  onMoveToken?: (id: string, x: number, y: number) => void;
  onAddAnnotation?: (annotation: MapAnnotation) => void;
  onMoveAnnotation?: (id: string, x: number, y: number) => void;
  onPaintFog?: (col: number, row: number, reveal: boolean) => void;
  readOnly?: boolean;
  /**
   * Render as the players see it: fog is solid black rather than a dim veil,
   * and tokens the DM has hidden or left in the dark are not drawn at all.
   */
  playerView?: boolean;
  /** Scale the stage to fill its container, for the player screen. */
  fitWidth?: boolean;
  /**
   * The DM's editor: open fitted to the visible area (the whole map in view),
   * with zoom in/out/fit controls; the area scrolls to pan when zoomed in.
   */
  zoomable?: boolean;
  /**
   * The DM-only layer, drawn above the fog so it reads even over hidden
   * ground. Never passed on the player view, whose payload doesn't carry it.
   */
  dmAnnotations?: MapAnnotation[];
  /** This round's movement trails by token id (flat cell polylines). DM only. */
  trails?: Record<string, number[]> | null;
}) {
  const { gridSize, gridCols, gridRows, feetPerCell, diagonalRule } = map;
  const width = gridCols * gridSize;
  const height = gridRows * gridSize;
  const image = useMapImage(map.imageUrl);

  const containerRef = useRef<HTMLDivElement>(null);
  const colors = useThemeColors();
  const t = useT();
  const fitWidthScale = useFitScale(containerRef, width, fitWidth);
  const dmFit = useFitWholeScale(containerRef, width, height, zoomable);
  /** The DM's zoom: null follows "fit", a number is a zoom they chose. */
  const [zoom, setZoom] = useState<number | null>(null);
  const scale = zoomable ? (zoom ?? dmFit) : fitWidthScale;

  function stepZoom(direction: 1 | -1) {
    const next = direction > 0 ? scale * ZOOM_STEP : scale / ZOOM_STEP;
    setZoom(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(next * 100) / 100)));
  }

  /** Measure tool: the anchor point and the live cursor, in cells. */
  const [measureFrom, setMeasureFrom] = useState<Point | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  /** Freehand stroke in progress, as flat cell coordinates. */
  const stroke = useRef<number[]>([]);
  const [drawing, setDrawing] = useState<number[] | null>(null);

  const isTemplateTool = ["circle", "cone", "line", "cube"].includes(tool);
  const isFogTool = tool === "fog-reveal" || tool === "fog-hide";
  /** True while the fog brush is held down, so a drag paints continuously. */
  const painting = useRef(false);

  /** Pointer position in (fractional) cell coordinates. */
  function pointerCell(e: Konva.KonvaEventObject<MouseEvent | TouchEvent>): Point | null {
    const pos = e.target.getStage()?.getPointerPosition();
    if (!pos) return null;
    // getPointerPosition is in screen pixels; undo the fit-to-width scale.
    return { x: pos.x / scale / gridSize, y: pos.y / scale / gridSize };
  }

  function handleMouseDown(e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) {
    if (readOnly) return;
    const cell = pointerCell(e);
    if (!cell) return;

    if (tool === "select") {
      if (e.target === e.target.getStage()) {
        onSelectToken?.(null);
        onSelectAnnotation?.(null);
      }
      return;
    }

    if (isFogTool) {
      painting.current = true;
      onPaintFog?.(Math.floor(cell.x), Math.floor(cell.y), tool === "fog-reveal");
      return;
    }

    if (tool === "measure") {
      // First click anchors, second click clears — snapped to cell centres.
      setMeasureFrom(measureFrom ? null : { x: Math.floor(cell.x), y: Math.floor(cell.y) });
      return;
    }

    if (tool === "draw" || tool === "arrow") {
      stroke.current = [cell.x, cell.y];
      setDrawing([cell.x, cell.y]);
      return;
    }

    if (tool === "text") {
      const text = window.prompt(t("battleMap.labelPrompt"));
      if (!text?.trim()) return;
      onAddAnnotation?.({
        id: crypto.randomUUID(),
        kind: "text",
        color: templateColor,
        x: cell.x,
        y: cell.y,
        text: text.trim().slice(0, 200),
      });
      return;
    }

    if (isTemplateTool) {
      onAddAnnotation?.({
        id: crypto.randomUUID(),
        kind: tool as MapAnnotation["kind"],
        color: templateColor,
        // Templates snap to a grid intersection so they line up with squares.
        x: snapToGrid(cell.x, gridCols),
        y: snapToGrid(cell.y, gridRows),
        rotation: 0,
        sizeFt: templateSizeFt,
        widthFt: tool === "line" ? 5 : undefined,
      });
    }
  }

  function handleMouseMove(e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) {
    const cell = pointerCell(e);
    if (!cell) return;
    if (tool === "measure" && measureFrom) {
      setCursor({ x: Math.floor(cell.x), y: Math.floor(cell.y) });
      return;
    }
    if (isFogTool) {
      // Track the hovered cell so the brush outline follows the pointer, and
      // keep painting while the button is held.
      setCursor({ x: Math.floor(cell.x), y: Math.floor(cell.y) });
      if (painting.current) {
        onPaintFog?.(Math.floor(cell.x), Math.floor(cell.y), tool === "fog-reveal");
      }
      return;
    }
    if (drawing) {
      // Thin the stroke so a long drag doesn't store thousands of points.
      const points = stroke.current;
      const lastX = points[points.length - 2];
      const lastY = points[points.length - 1];
      if (Math.hypot(cell.x - lastX, cell.y - lastY) < 0.15) return;
      stroke.current = [...points, cell.x, cell.y];
      setDrawing(stroke.current);
    }
  }

  function handleMouseUp() {
    painting.current = false;
    if (!drawing) return;
    const points = stroke.current;
    stroke.current = [];
    setDrawing(null);
    if (points.length < 4) return;

    onAddAnnotation?.({
      id: crypto.randomUUID(),
      kind: tool === "arrow" ? "arrow" : "freehand",
      color: templateColor,
      x: 0,
      y: 0,
      // An arrow only needs its two ends; freehand keeps the whole path.
      points:
        tool === "arrow"
          ? [points[0], points[1], points[points.length - 2], points[points.length - 1]]
          : points,
    });
  }

  const measureFeet =
    measureFrom && cursor
      ? gridDistanceFeet(measureFrom, cursor, diagonalRule, feetPerCell)
      : null;

  // Players only see tokens that aren't hidden and aren't standing in fog.
  const visibleTokens = playerView
    ? map.tokens.filter((t) => tokenVisibleToPlayers(t, map.fog, map.fogEnabled))
    : map.tokens;

  const fogLayer =
    map.fogEnabled && map.fog ? (
      <Layer listening={false}>
        {fogRects(map.fog).map((rect, i) => (
          <Rect
            key={i}
            x={rect.x * gridSize}
            y={rect.y * gridSize}
            width={rect.w * gridSize}
            height={rect.h * gridSize}
            fill={playerView ? "#000000" : "rgba(0,0,0,0.62)"}
          />
        ))}
      </Layer>
    ) : null;

  return (
    // min-w-0: as a grid item, never grow to the zoomed stage's width; scroll instead.
    <div className={zoomable ? "relative min-w-0" : undefined}>
    {zoomable && (
      <div className="absolute right-2 top-2 z-10 flex items-center gap-1 rounded-md border border-border bg-card/90 p-1 shadow-sm">
        <button
          type="button"
          onClick={() => stepZoom(-1)}
          disabled={scale <= MIN_ZOOM}
          className="rounded p-1 hover:bg-muted disabled:opacity-40"
          title={t("battleMap.zoomOut")}
          aria-label={t("battleMap.zoomOut")}
        >
          <Minus className="size-3.5" />
        </button>
        <span className="w-10 text-center text-xs tabular-nums" data-testid="map-zoom">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => stepZoom(1)}
          disabled={scale >= MAX_ZOOM}
          className="rounded p-1 hover:bg-muted disabled:opacity-40"
          title={t("battleMap.zoomIn")}
          aria-label={t("battleMap.zoomIn")}
        >
          <Plus className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(null)}
          aria-pressed={zoom === null}
          className={cn(
            "flex items-center gap-1 rounded px-1.5 py-1 text-xs hover:bg-muted",
            zoom === null && "text-primary",
          )}
          title={t("battleMap.zoomFitHint")}
        >
          <Maximize2 className="size-3" /> {t("battleMap.zoomFit")}
        </button>
      </div>
    )}
    <div
      ref={containerRef}
      className={fitWidth ? "w-full" : "overflow-auto rounded-lg border border-border bg-[var(--map-surface)]"}
      style={zoomable ? { maxHeight: `${DM_VIEW_HEIGHT_VH}vh` } : undefined}
      data-testid={zoomable ? "dm-map-viewport" : undefined}
    >
      <Stage
        width={width * scale}
        height={height * scale}
        scaleX={scale}
        scaleY={scale}
        onMouseDown={handleMouseDown}
        onTouchStart={handleMouseDown}
        onMouseMove={handleMouseMove}
        onTouchMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onTouchEnd={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{ cursor: readOnly || tool === "select" ? "default" : "crosshair" }}
      >
        {/* Background image */}
        <Layer listening={false}>
          <Rect width={width} height={height} fill={colors.mapSurface} />
          {image && <KonvaImage image={image} width={width} height={height} />}
        </Layer>

        {/* Grid */}
        <Layer listening={false}>
          <GridLines cols={gridCols} rows={gridRows} size={gridSize} color={colors.mapGrid} />
        </Layer>

        {/* Annotations sit under the tokens so combatants stay readable */}
        <Layer>
          {map.annotations.map((annotation) => (
            <AnnotationShape
              key={annotation.id}
              annotation={annotation}
              gridSize={gridSize}
              gridCols={gridCols}
              gridRows={gridRows}
              feetPerCell={feetPerCell}
              selected={annotation.id === selectedAnnotationId}
              draggable={!readOnly && tool === "select"}
              onSelect={() => onSelectAnnotation?.(annotation.id)}
              onMove={(x, y) => onMoveAnnotation?.(annotation.id, x, y)}
            />
          ))}
        </Layer>

        {/*
          Players get solid black fog over everything. On the DM's screen the
          fog is a dim veil drawn *under* the tokens, so a combatant hidden in
          the dark is still plainly visible to the DM (drawn dashed and faded,
          like a hidden token, to say players can't see it).
        */}
        {!playerView && fogLayer}

        {/* This round's movement trails (DM only), under the tokens */}
        {!playerView && trails && (
          <Layer listening={false}>
            {map.tokens.map((token) => {
              const path = trails[token.id];
              if (!path || path.length < 4) return null;
              const half = Math.max(1, token.sizeCells) / 2;
              const points = path.map((v) => (v + half) * gridSize);
              return (
                <Group key={token.id} opacity={0.75}>
                  <Line
                    points={points}
                    stroke={token.color}
                    strokeWidth={Math.max(2, gridSize / 14)}
                    dash={[gridSize / 6, gridSize / 8]}
                    lineCap="round"
                    lineJoin="round"
                  />
                  <Circle
                    x={points[0]}
                    y={points[1]}
                    radius={Math.max(3, gridSize / 9)}
                    stroke={token.color}
                    strokeWidth={2}
                    fill="rgba(0,0,0,0.4)"
                  />
                </Group>
              );
            })}
          </Layer>
        )}

        {/* Tokens */}
        <Layer>
          {visibleTokens.map((token) => (
            <TokenShape
              key={token.id}
              token={token}
              imageUrl={tokenImages[token.id]}
              highlighted={highlightTokenIds?.includes(token.id) ?? false}
              status={statuses[token.id]}
              gridSize={gridSize}
              gridCols={gridCols}
              gridRows={gridRows}
              selected={token.id === selectedTokenId}
              unseenByPlayers={
                !playerView && !tokenVisibleToPlayers(token, map.fog, map.fogEnabled)
              }
              draggable={
                (!readOnly && tool === "select") ||
                (draggableTokenIds?.includes(token.id) ?? false)
              }
              onSelect={() => onSelectToken?.(token.id)}
              onMove={(x, y) => onMoveToken?.(token.id, x, y)}
            />
          ))}
        </Layer>

        {playerView && fogLayer}

        {/* The DM-only layer: above the fog, so notes on hidden ground read */}
        {!playerView && dmAnnotations && dmAnnotations.length > 0 && (
          <Layer>
            {dmAnnotations.map((annotation) => (
              <AnnotationShape
                key={annotation.id}
                annotation={annotation}
                gridSize={gridSize}
                gridCols={gridCols}
                gridRows={gridRows}
                feetPerCell={feetPerCell}
                selected={annotation.id === selectedAnnotationId}
                draggable={!readOnly && tool === "select"}
                dmOnly
                onSelect={() => onSelectAnnotation?.(annotation.id)}
                onMove={(x, y) => onMoveAnnotation?.(annotation.id, x, y)}
              />
            ))}
          </Layer>
        )}

        {/* Live overlays: the stroke being drawn and the measuring tape */}
        <Layer listening={false}>
          {drawing && drawing.length >= 4 && (
            <Line
              points={drawing.map((v) => v * gridSize)}
              stroke={templateColor}
              strokeWidth={3}
              lineCap="round"
              lineJoin="round"
              tension={tool === "arrow" ? 0 : 0.4}
            />
          )}
          {measureFrom && cursor && tool === "measure" && (
            <MeasureOverlay
              from={measureFrom}
              to={cursor}
              gridSize={gridSize}
              feet={measureFeet ?? 0}
            />
          )}
          {/* Fog brush footprint, so the DM can see what a click will cover */}
          {isFogTool && cursor && (
            <Rect
              x={(cursor.x - Math.floor(brushCells / 2)) * gridSize}
              y={(cursor.y - Math.floor(brushCells / 2)) * gridSize}
              width={brushCells * gridSize}
              height={brushCells * gridSize}
              stroke={tool === "fog-reveal" ? "#facc15" : "#60a5fa"}
              strokeWidth={2}
              dash={[6, 4]}
            />
          )}
        </Layer>
      </Stage>
    </div>
    </div>
  );
}

/** Zoom bounds and step for the DM's map controls. */
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 3;
const ZOOM_STEP = 1.25;
/** How much of the window height the DM's map viewport may take. */
const DM_VIEW_HEIGHT_VH = 75;

/**
 * Scale that fits the whole map inside the DM's viewport: the container's
 * width, and the viewport height cap. Never enlarges past 1:1, so a small map
 * keeps its drawn cell size. Follows container and window resizes.
 */
function useFitWholeScale(
  ref: React.RefObject<HTMLDivElement | null>,
  naturalWidth: number,
  naturalHeight: number,
  enabled: boolean,
) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const update = () =>
      setBox({ w: el.clientWidth, h: (window.innerHeight * DM_VIEW_HEIGHT_VH) / 100 });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [ref, enabled]);

  if (!enabled || !box || box.w <= 0 || naturalWidth <= 0 || naturalHeight <= 0) return 1;
  // Leave a couple of pixels for the border so a fitted map never scrolls.
  const fit = Math.min((box.w - 2) / naturalWidth, (box.h - 2) / naturalHeight, 1);
  return Math.max(MIN_ZOOM, Math.floor(fit * 1000) / 1000);
}

/**
 * Load a map image into an HTMLImageElement for Konva. The loaded URL is kept
 * with the element so swapping the map image doesn't flash the previous one
 * while the new file decodes.
 */
function useMapImage(url: string | null) {
  const [loaded, setLoaded] = useState<{ url: string; image: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!url) return;
    const img = new window.Image();
    img.src = url;
    img.onload = () => setLoaded({ url, image: img });
    return () => {
      img.onload = null;
    };
  }, [url]);
  return loaded && loaded.url === url ? loaded.image : null;
}

/**
 * Scale factor that fits the stage to its container's width, for the player
 * screen where the map has to fill a TV rather than scroll. Capped at 2x so a
 * small map on a big display doesn't turn into a handful of giant squares.
 */
function useFitScale(
  ref: React.RefObject<HTMLDivElement | null>,
  naturalWidth: number,
  enabled: boolean,
) {
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, enabled]);

  if (!enabled || containerWidth <= 0 || naturalWidth <= 0) return 1;
  return Math.min(2, containerWidth / naturalWidth);
}

function GridLines({ cols, rows, size, color }: { cols: number; rows: number; size: number; color: string }) {
  const width = cols * size;
  const height = rows * size;
  const lines: React.ReactNode[] = [];
  for (let c = 0; c <= cols; c++) {
    lines.push(
      <Line
        key={`v${c}`}
        points={[c * size, 0, c * size, height]}
        stroke={color}
        strokeWidth={1}
      />,
    );
  }
  for (let r = 0; r <= rows; r++) {
    lines.push(
      <Line
        key={`h${r}`}
        points={[0, r * size, width, r * size]}
        stroke={color}
        strokeWidth={1}
      />,
    );
  }
  return <>{lines}</>;
}

/** The measuring tape: a line from anchor to cursor with the distance in feet. */
function MeasureOverlay({
  from,
  to,
  gridSize,
  feet,
}: {
  from: Point;
  to: Point;
  gridSize: number;
  feet: number;
}) {
  const t = useT();
  // Measure between cell centres, which is where a creature stands.
  const x1 = (from.x + 0.5) * gridSize;
  const y1 = (from.y + 0.5) * gridSize;
  const x2 = (to.x + 0.5) * gridSize;
  const y2 = (to.y + 0.5) * gridSize;
  return (
    <>
      <Line points={[x1, y1, x2, y2]} stroke="#facc15" strokeWidth={2} dash={[8, 4]} />
      <Circle x={x1} y={y1} radius={4} fill="#facc15" />
      <Circle x={x2} y={y2} radius={4} fill="#facc15" />
      <Label x={x2} y={y2 - 14}>
        <Tag fill="#facc15" cornerRadius={4} pointerDirection="down" pointerWidth={8} pointerHeight={6} />
        <Text text={t("battleMap.feet", { feet })} fontSize={13} fontStyle="bold" padding={5} fill="#000000" />
      </Label>
    </>
  );
}

function AnnotationShape({
  annotation,
  gridSize,
  gridCols,
  gridRows,
  feetPerCell,
  selected,
  draggable,
  dmOnly = false,
  onSelect,
  onMove,
}: {
  annotation: MapAnnotation;
  gridSize: number;
  gridCols: number;
  gridRows: number;
  feetPerCell: number;
  selected: boolean;
  draggable: boolean;
  /** A DM-only mark: drawn dashed so it never passes for a shared one. */
  dmOnly?: boolean;
  onSelect: () => void;
  onMove: (x: number, y: number) => void;
}) {
  const dash = dmOnly ? [8, 5] : undefined;
  const common = {
    onMouseDown: (e: Konva.KonvaEventObject<MouseEvent>) => {
      e.cancelBubble = true;
      onSelect();
    },
    onTap: (e: Konva.KonvaEventObject<Event>) => {
      e.cancelBubble = true;
      onSelect();
    },
    draggable,
    onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => {
      const node = e.target;
      onMove(
        Math.max(0, Math.min(gridCols, node.x() / gridSize)),
        Math.max(0, Math.min(gridRows, node.y() / gridSize)),
      );
    },
  };

  const stroke = selected ? "#ffffff" : annotation.color;
  const strokeWidth = selected ? 3 : 2;

  // Freehand strokes and arrows carry absolute points, so they draw at the
  // origin and move by their own offset rather than an x/y anchor.
  if (annotation.kind === "freehand" || annotation.kind === "arrow") {
    const points = (annotation.points ?? []).map((v) => v * gridSize);
    if (points.length < 4) return null;
    const Shape = annotation.kind === "arrow" ? Arrow : Line;
    return (
      <Shape
        {...common}
        x={annotation.x * gridSize}
        y={annotation.y * gridSize}
        points={points}
        stroke={stroke}
        strokeWidth={strokeWidth}
        dash={dash}
        fill={annotation.kind === "arrow" ? annotation.color : undefined}
        lineCap="round"
        lineJoin="round"
        tension={annotation.kind === "freehand" ? 0.4 : 0}
        hitStrokeWidth={16}
      />
    );
  }

  if (annotation.kind === "text") {
    return (
      <Label {...common} x={annotation.x * gridSize} y={annotation.y * gridSize}>
        <Tag
          fill={annotation.color}
          cornerRadius={4}
          stroke={selected ? "#ffffff" : dmOnly ? "#000000" : undefined}
          strokeWidth={selected ? 2 : dmOnly ? 1.5 : 0}
          dash={dmOnly && !selected ? [4, 3] : undefined}
        />
        <Text text={annotation.text ?? ""} fontSize={13} padding={5} fill="#ffffff" />
      </Label>
    );
  }

  if (annotation.kind === "circle") {
    return (
      <Circle
        {...common}
        x={annotation.x * gridSize}
        y={annotation.y * gridSize}
        radius={aoeRadiusCells(annotation, feetPerCell) * gridSize}
        fill={`${annotation.color}40`}
        stroke={stroke}
        strokeWidth={strokeWidth}
        dash={dash}
      />
    );
  }

  const points = aoePoints(annotation, feetPerCell);
  if (!points) return null;
  return (
    <Line
      {...common}
      x={annotation.x * gridSize}
      y={annotation.y * gridSize}
      points={points.map((v) => v * gridSize)}
      closed
      fill={`${annotation.color}40`}
      stroke={stroke}
      strokeWidth={strokeWidth}
      dash={dash}
    />
  );
}

function TokenShape({
  token,
  imageUrl,
  highlighted,
  status,
  gridSize,
  gridCols,
  gridRows,
  selected,
  unseenByPlayers = false,
  draggable,
  onSelect,
  onMove,
}: {
  token: BattleToken;
  imageUrl?: string;
  highlighted: boolean;
  status?: TokenStatus;
  gridSize: number;
  gridCols: number;
  gridRows: number;
  selected: boolean;
  /**
   * DM view: players can't see this token (hidden, or standing in fog). It is
   * drawn dashed and faded, but never covered, so the DM can always find it.
   */
  unseenByPlayers?: boolean;
  draggable: boolean;
  onSelect: () => void;
  onMove: (x: number, y: number) => void;
}) {
  const size = Math.max(1, token.sizeCells);
  const dimmed = !!token.hidden || unseenByPlayers;
  const px = size * gridSize;
  const radius = px / 2 - 2;

  const down = status ? status.hpCurrent <= 0 : false;
  const bloodied = status ? !down && status.hpMax > 0 && status.hpCurrent <= status.hpMax / 2 : false;
  const fontSize = Math.max(9, Math.min(14, gridSize / 4.5));
  const image = useTokenImage(imageUrl);
  const ring = selected ? "#ffffff" : down ? "#dc2626" : token.color;

  function handleDragEnd(e: Konva.KonvaEventObject<DragEvent>) {
    const node = e.target;
    // Konva reports pixels; the map stores cells, snapped to the grid.
    const x = snapToGrid(node.x() / gridSize, gridCols - size);
    const y = snapToGrid(node.y() / gridSize, gridRows - size);
    node.position({ x: x * gridSize, y: y * gridSize });
    onMove(x, y);
  }

  return (
    <Group
      x={token.x * gridSize}
      y={token.y * gridSize}
      draggable={draggable}
      onDragEnd={handleDragEnd}
      onMouseDown={(e) => {
        e.cancelBubble = true;
        onSelect();
      }}
      onTap={(e) => {
        e.cancelBubble = true;
        onSelect();
      }}
      opacity={dimmed ? 0.6 : 1}
    >
      {highlighted && (
        <Circle
          x={px / 2}
          y={px / 2}
          radius={radius + 4}
          stroke="#f97316"
          strokeWidth={3}
          dash={[5, 3]}
          shadowColor="#f97316"
          shadowBlur={8}
          listening={false}
        />
      )}

      {/* The disc is the hit area, and what shows while art is still loading. */}
      <Circle
        x={px / 2}
        y={px / 2}
        radius={radius}
        fill={token.color}
        stroke={image ? undefined : selected ? "#ffffff" : down ? "#dc2626" : "rgba(0,0,0,0.6)"}
        strokeWidth={image ? 0 : selected ? 3 : 2}
        dash={dimmed ? [6, 4] : undefined}
      />

      {image && (
        <>
          <Group
            listening={false}
            clipFunc={(ctx) => {
              ctx.arc(px / 2, px / 2, radius, 0, Math.PI * 2, false);
            }}
          >
            <KonvaImage image={image} {...coverSquare(image, px)} />
          </Group>
          {/* Coloured ring keeps side/identity readable over the art. */}
          <Circle
            x={px / 2}
            y={px / 2}
            radius={radius}
            stroke={ring}
            strokeWidth={selected ? 4 : 3}
            dash={dimmed ? [6, 4] : undefined}
            listening={false}
          />
        </>
      )}

      {/* Name — centred on a plain disc, tucked along the bottom over art. */}
      <Text
        y={image ? px - fontSize - 12 : px / 2 - fontSize / 2}
        width={px}
        align="center"
        text={token.label}
        fontSize={image ? Math.max(8, fontSize - 2) : fontSize}
        fontStyle="bold"
        fill="#ffffff"
        shadowColor="#000000"
        shadowBlur={image ? 4 : 3}
        shadowOpacity={1}
        listening={false}
      />

      {/* HP bar for combatants linked to the encounter */}
      {status && status.hpMax > 0 && (
        <>
          <Rect
            x={4}
            y={px - 9}
            width={px - 8}
            height={5}
            fill="rgba(0,0,0,0.7)"
            cornerRadius={2}
            listening={false}
          />
          <Rect
            x={4}
            y={px - 9}
            width={Math.max(0, Math.min(1, status.hpCurrent / status.hpMax)) * (px - 8)}
            height={5}
            fill={down ? "#dc2626" : bloodied ? "#f59e0b" : "#22c55e"}
            cornerRadius={2}
            listening={false}
          />
        </>
      )}

      {/* Condition count badge */}
      {status && status.conditions.length > 0 && (
        <Group listening={false}>
          <Circle x={px - 7} y={7} radius={7} fill="#f59e0b" stroke="#000000" strokeWidth={1} />
          <Text
            x={px - 14}
            y={2}
            width={14}
            align="center"
            text={String(status.conditions.length)}
            fontSize={10}
            fontStyle="bold"
            fill="#000000"
          />
        </Group>
      )}
    </Group>
  );
}
