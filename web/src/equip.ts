export interface EquippedMoves {
  moves: number[];
  ppUps: number[];
}

/** Whether a move is one of the equipped ones (the empty slot, id 0, never counts). */
export const isEquipped = (moves: number[], move: number) => move !== 0 && moves.includes(move);

/** The first slot without a move, or -1 when the four are taken. */
export const firstEmptySlot = (moves: number[]) => moves.indexOf(0);

/**
 * Puts a move in the draft: in the first empty slot, or in `replaceIndex` when the four are taken.
 * The slot that changes gets its PP Ups back to 0. Returns null when nothing can be equipped
 * (already equipped, or no free slot and no slot chosen).
 */
export function equipMove(moves: number[], ppUps: number[], move: number, replaceIndex?: number): EquippedMoves | null {
  if (move === 0 || isEquipped(moves, move)) return null;
  const index = firstEmptySlot(moves) >= 0 ? firstEmptySlot(moves) : replaceIndex;
  if (index === undefined || index < 0 || index >= moves.length) return null;
  return {
    moves: moves.map((m, i) => (i === index ? move : m)),
    ppUps: ppUps.map((p, i) => (i === index ? 0 : p)),
  };
}

export type EquipIntent =
  | { kind: "equip"; result: EquippedMoves }
  | { kind: "choose"; move: number }
  | { kind: "none" };

/**
 * What pressing Equip on a move does: put it in the first empty slot, ask which move to replace
 * when the four are taken, or nothing when it is already equipped.
 */
export function equipIntent(moves: number[], ppUps: number[], move: number): EquipIntent {
  if (move === 0 || isEquipped(moves, move)) return { kind: "none" };
  if (firstEmptySlot(moves) < 0) return { kind: "choose", move };
  const result = equipMove(moves, ppUps, move);
  return result ? { kind: "equip", result } : { kind: "none" };
}

export type LevelMark = "start" | "evolve" | "locked";

/** How a level-up entry is flagged: level 1 is the starting moveset, 0 comes when evolving, above the current level is not reached yet. */
export function levelMark(level: number, currentLevel: number): LevelMark | null {
  if (level === 0) return "evolve";
  if (level === 1) return "start";
  return level > currentLevel ? "locked" : null;
}

/** The move waiting for a slot to replace, if the question still applies: only a full row with the move not yet equipped has something to ask. */
export function pendingMove(choosing: number | null, moves: number[]): number | null {
  if (choosing === null || firstEmptySlot(moves) >= 0 || isEquipped(moves, choosing)) return null;
  return choosing;
}

/** Pressing Equip on a row: equips straight away, or hands the move to `choose` when the four slots are taken. */
export function pressEquip(
  moves: number[],
  ppUps: number[],
  move: number,
  done: { onEquip: (result: EquippedMoves) => void; choose: (move: number) => void },
) {
  const intent = equipIntent(moves, ppUps, move);
  if (intent.kind === "choose") done.choose(intent.move);
  else if (intent.kind === "equip") done.onEquip(intent.result);
}
