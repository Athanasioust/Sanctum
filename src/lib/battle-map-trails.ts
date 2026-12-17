/**
 * Per-round movement trails for the battle map (DM-side only).
 *
 * A trail is a short polyline per token: where it stood when the round began,
 * then each place it was dropped this round. Nothing is stored per pixel of a
 * drag, only the drop points, and each path is capped, so a busy round stays a
 * few hundred bytes. The server records trails whenever tokens move (the DM's
 * own saves and a player's move alike), and a new round, or a different
 * encounter, starts them afresh.
 *
 * Pure functions, no server or browser APIs: the DM's editor runs the same
 * code for instant feedback before the server's copy comes back.
 */
import type { BattleToken, MovementTrails } from "@/db/schema";

/** Most points kept per token: the start of the round plus the latest drops. */
export const MAX_TRAIL_POINTS = 12;

/** The round a map's trails belong to: its linked encounter's current round. */
export type TrailRound = { encounterId: number; round: number };

/** Whether stored trails belong to this round of this encounter. */
export function trailsAreCurrent(
  trails: MovementTrails | null | undefined,
  at: TrailRound | null,
): trails is MovementTrails {
  return !!trails && !!at && trails.encounterId === at.encounterId && trails.round === at.round;
}

/**
 * Trails after tokens move from `before` to `after`. Returns the stored value
 * unchanged when nothing moved, null when the map has no linked round to tie
 * trails to.
 */
export function recordTokenMoves(
  trails: MovementTrails | null | undefined,
  before: BattleToken[],
  after: BattleToken[],
  at: TrailRound | null,
): MovementTrails | null {
  if (!at) return null;
  const base: MovementTrails = trailsAreCurrent(trails, at)
    ? trails
    : { encounterId: at.encounterId, round: at.round, paths: {} };

  const previous = new Map(before.map((t) => [t.id, t]));
  const present = new Set(after.map((t) => t.id));
  let changed = base !== trails;
  const paths: Record<string, number[]> = {};

  // Tokens that were removed take their trails with them.
  for (const [id, path] of Object.entries(base.paths)) {
    if (present.has(id)) paths[id] = path;
    else changed = true;
  }

  for (const token of after) {
    const old = previous.get(token.id);
    if (!old || (old.x === token.x && old.y === token.y)) continue;
    const path = paths[token.id] ?? [old.x, old.y];
    const lastX = path[path.length - 2];
    const lastY = path[path.length - 1];
    if (lastX === token.x && lastY === token.y) continue;
    let next = [...path, token.x, token.y];
    if (next.length / 2 > MAX_TRAIL_POINTS) {
      // Keep where the round started, drop the oldest waypoints after it.
      next = [next[0], next[1], ...next.slice(next.length - (MAX_TRAIL_POINTS - 1) * 2)];
    }
    paths[token.id] = next;
    changed = true;
  }

  return changed ? { ...base, paths } : (trails ?? base);
}
