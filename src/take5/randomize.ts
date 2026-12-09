import { PARAMS, type Param, getValue, setValue } from './params';

export type Rng = () => number;

/**
 * Move one parameter towards a random value.
 * amount 0..1: continuous values are blended (amount=1 is fully random within range);
 * discrete values (toggles, enums, octave steps) change with probability amount^2, so low amounts
 * stay close to the original sound (15 % -> about 2 % chance per switch); 100 % changes them all.
 */
export function randomizeParam(data: Uint8Array, p: Param, amount: number, rng: Rng = Math.random): boolean {
  const lo = p.randomMin ?? p.min;
  const hi = p.randomMax ?? p.max;
  const cur = getValue(data, p);
  let next = cur;
  if (p.kind === 'knob') {
    const target = lo + rng() * (hi - lo);
    next = Math.round(cur + (target - cur) * amount);
  } else if (rng() < amount * amount) {
    if (hi > lo) {
      // pick a different value
      const span = hi - lo + 1;
      const offset = 1 + Math.floor(rng() * (span - 1));
      next = lo + ((Math.max(lo, Math.min(hi, cur)) - lo + offset) % span);
    }
  }
  next = Math.max(p.min, Math.min(p.max, next));
  if (next !== cur) {
    setValue(data, p, next);
    return true;
  }
  return false;
}

export function randomizePatch(
  data: Uint8Array, amount: number, locked: Set<string>, rng: Rng = Math.random, only?: Param[],
): string[] {
  const changed: string[] = [];
  for (const p of only ?? PARAMS) {
    if (locked.has(p.id)) continue;
    if (randomizeParam(data, p, amount, rng)) changed.push(p.id);
  }
  return changed;
}
