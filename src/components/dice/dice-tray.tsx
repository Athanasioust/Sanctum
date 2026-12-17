"use client";

import { useEffect, useRef, useState } from "react";
import type { DieRoll, RollResult } from "@/lib/dice";
import { cn } from "@/lib/utils";

/**
 * The animated dice tray: each die of a roll tumbles in and lands on its face.
 *
 * Purely cosmetic. The roll is computed before this mounts (`roll()` in
 * `src/lib/dice.ts`), logged and added to history straight away; the tray is
 * handed the finished result and only *shows* it. The faces flickering past
 * while a die tumbles are decoration and never feed back into anything.
 *
 * Deliberately dependency-free (CSS 3D transforms and SVG, no WebGL or physics
 * engine): nothing to bundle, nothing fetched, and nothing left running when
 * the panel closes, since unmounting cancels every animation frame.
 */

/** Dice beyond this many settle instantly into a "+N" chip, to stay light on slow laptops. */
export const MAX_ANIMATED_DICE = 12;
/** How long one die tumbles before it settles. */
const TUMBLE_MS = 850;
/** Each die starts a little after the one before it. */
const STAGGER_MS = 70;
/** How often a tumbling die flicks to another face. */
const FLICKER_MS = 70;

/** When the last animated die of a roll with `diceCount` dice has landed. */
export function trayDuration(diceCount: number): number {
  const shown = Math.max(1, Math.min(diceCount, MAX_ANIMATED_DICE));
  return TUMBLE_MS + (shown - 1) * STAGGER_MS;
}

export function DiceTray({
  result,
  onSettled,
  label,
}: {
  result: RollResult;
  /** Called once when every die has landed, or the DM clicks to skip. */
  onSettled: () => void;
  /** Screen-reader label for the tray. */
  label: string;
}) {
  const settledRef = useRef(onSettled);
  useEffect(() => {
    settledRef.current = onSettled;
  });

  const shown = result.rolls.slice(0, MAX_ANIMATED_DICE);
  const extra = result.rolls.length - shown.length;
  const duration = trayDuration(result.rolls.length);

  useEffect(() => {
    const timer = setTimeout(() => settledRef.current(), duration + 40);
    return () => clearTimeout(timer);
  }, [duration]);

  return (
    <div
      className="dice-stage flex min-h-16 cursor-pointer flex-wrap items-center justify-center gap-2 py-2"
      onClick={() => settledRef.current()}
      role="img"
      aria-label={label}
      data-testid="dice-tray"
    >
      {shown.map((die, i) =>
        die.sides === 100 ? (
          <PercentileDice key={i} die={die} index={i} />
        ) : (
          <AnimatedDie
            key={i}
            sides={die.sides}
            shape={shapeFor(die.sides)}
            min={1}
            count={die.sides}
            final={die.value}
            format={String}
            dropped={die.dropped}
            index={i}
          />
        ),
      )}
      {extra > 0 && (
        <span className="rounded-md border border-border px-2 py-1 text-xs tabular-nums text-muted-foreground">
          +{extra}
        </span>
      )}
    </div>
  );
}

/**
 * A d100 as a table rolls it: a percentile die (00–90) and a d10 (0–9).
 * 100 reads as 00 + 0.
 */
function PercentileDice({ die, index }: { die: DieRoll; index: number }) {
  const tens = Math.floor((die.value % 100) / 10);
  const units = die.value % 10;
  return (
    <span className="flex gap-1" title={`d100: ${die.value}`}>
      <AnimatedDie
        sides={100}
        shape="d10"
        min={0}
        count={10}
        final={tens}
        format={(f) => String(f * 10).padStart(2, "0")}
        dropped={die.dropped}
        index={index}
      />
      <AnimatedDie
        sides={10}
        shape="d10"
        min={0}
        count={10}
        final={units}
        format={String}
        dropped={die.dropped}
        index={index}
        offset={1}
      />
    </span>
  );
}

type Shape = "d4" | "d6" | "d8" | "d10" | "d12" | "d20" | "other";

function shapeFor(sides: number): Shape {
  switch (sides) {
    case 4:
      return "d4";
    case 6:
      return "d6";
    case 8:
      return "d8";
    case 10:
      return "d10";
    case 12:
      return "d12";
    case 20:
      return "d20";
    default:
      return "other";
  }
}

function AnimatedDie({
  sides,
  shape,
  min,
  count,
  final,
  format,
  dropped,
  index,
  offset = 0,
}: {
  sides: number;
  shape: Shape;
  /** Lowest face and number of faces, for the faces flicked through mid-tumble. */
  min: number;
  count: number;
  /** The face it lands on: the real roll. */
  final: number;
  format: (face: number) => string;
  dropped: boolean;
  index: number;
  /** A second die of the same roll (d100's units die) starts a beat later. */
  offset?: number;
}) {
  const [face, setFace] = useState<number | null>(null);
  const [settled, setSettled] = useState(false);
  const delay = index * STAGGER_MS + offset * 40;

  useEffect(() => {
    let frame = 0;
    let lastFlick = -Infinity;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      if (elapsed >= delay + TUMBLE_MS) {
        setFace(final);
        setSettled(true);
        return;
      }
      if (now - lastFlick >= FLICKER_MS) {
        lastFlick = now;
        // Decoration only: the face shown while it spins, never the result.
        setFace(min + Math.floor(Math.random() * count));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [delay, final, min, count]);

  // Vary each die's throw a little, by position, so a handful don't move in lockstep.
  const k = index + offset * 3;
  const style = {
    "--die-delay": `${delay}ms`,
    "--die-ms": `${TUMBLE_MS}ms`,
    "--die-from-x": `${-60 + ((k * 37) % 50)}px`,
    "--die-rx": `${240 + ((k * 53) % 180)}deg`,
    "--die-ry": `${-260 + ((k * 71) % 160)}deg`,
    "--die-rz": `${-200 + ((k * 29) % 140)}deg`,
  } as React.CSSProperties;

  return (
    <span
      className={cn(
        "dice-tumble inline-block size-13 transition-opacity duration-300",
        settled && dropped && "opacity-40",
      )}
      style={style}
      data-settled={settled ? "true" : "false"}
      data-face={settled ? format(final) : undefined}
      data-sides={sides}
    >
      <svg viewBox="0 0 100 100" className="size-full overflow-visible" aria-hidden="true">
        <DieBody shape={shape} />
        <text
          x="50"
          y={shape === "d4" ? 70 : 54}
          textAnchor="middle"
          dominantBaseline="middle"
          className="fill-primary-foreground font-semibold tabular-nums"
          style={{ fontSize: format(face ?? final).length > 2 ? 24 : 30 }}
          textDecoration={settled && dropped ? "line-through" : undefined}
        >
          {face === null ? "" : format(face)}
        </text>
      </svg>
    </span>
  );
}

/** A die's silhouette with a couple of shaded facets, so it reads as a solid. */
function DieBody({ shape }: { shape: Shape }) {
  const body = "fill-primary stroke-primary";
  const light = "fill-white/25";
  const dark = "fill-black/25";
  const edge = { strokeWidth: 3, strokeLinejoin: "round" as const };

  switch (shape) {
    case "d4":
      return (
        <g {...edge}>
          <polygon points="50,6 95,90 5,90" className={body} />
          <polygon points="50,6 50,64 5,90" className={light} />
          <polygon points="50,6 95,90 50,64" className={dark} />
        </g>
      );
    case "d6":
      return (
        <g {...edge}>
          <rect x="10" y="10" width="80" height="80" rx="14" className={body} />
          <polygon points="10,24 24,10 76,10 62,24" className={light} />
          <polygon points="76,10 90,24 90,76 76,90 76,24" className={dark} />
        </g>
      );
    case "d8":
      return (
        <g {...edge}>
          <polygon points="50,4 95,50 50,96 5,50" className={body} />
          <polygon points="50,4 5,50 95,50" className={light} />
          <polygon points="5,50 95,50 50,96" className={dark} opacity={0.6} />
        </g>
      );
    case "d10":
      return (
        <g {...edge}>
          <polygon points="50,4 95,42 50,96 5,42" className={body} />
          <polygon points="50,4 5,42 50,62" className={light} />
          <polygon points="50,4 95,42 50,62" className={dark} opacity={0.5} />
          <polygon points="5,42 50,62 50,96" className={dark} />
        </g>
      );
    case "d12": {
      const outer = polygonPoints(5, 46, 50, 52);
      const inner = polygonPoints(5, 25, 50, 54);
      return (
        <g {...edge}>
          <polygon points={outer} className={body} />
          <polygon points={inner} className={light} />
        </g>
      );
    }
    case "d20":
      return (
        <g {...edge}>
          <polygon points="50,3 92,27 92,73 50,97 8,73 8,27" className={body} />
          <polygon points="50,3 92,27 76,66 24,66 8,27" className={light} opacity={0.6} />
          <polygon points="50,22 78,68 22,68" className={light} />
          <polygon points="22,68 78,68 50,97" className={dark} />
        </g>
      );
    default:
      return (
        <g {...edge}>
          <circle cx="50" cy="50" r="44" className={body} />
          <circle cx="40" cy="38" r="22" className={light} />
        </g>
      );
  }
}

/** Points of a regular polygon, first corner straight up. */
function polygonPoints(sides: number, radius: number, cx: number, cy: number): string {
  return Array.from({ length: sides }, (_, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / sides;
    return `${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`;
  }).join(" ");
}
