import type { Model } from './types';

export interface TriGeom {
  /** 2A, signed: positive for counterclockwise i,j,m. */
  A2: number;
  A: number;
  /** longest edge */
  Lmax: number;
  /** quality q = 2|A| / Lmax^2 (equilateral 0.866, right isosceles 0.5, degenerate -> 0) */
  q: number;
}

export function triGeom(m: Pick<Model, 'nodes'>, e: readonly [number, number, number]): TriGeom {
  const [p, r, s] = e.map(n => m.nodes[n - 1]);
  const A2 = p.x * (r.y - s.y) + r.x * (s.y - p.y) + s.x * (p.y - r.y);
  const d = (a: typeof p, b: typeof p) => Math.hypot(a.x - b.x, a.y - b.y);
  const Lmax = Math.max(d(p, r), d(r, s), d(s, p));
  return { A2, A: Math.abs(A2) / 2, Lmax, q: Lmax > 0 ? Math.abs(A2) / (Lmax * Lmax) : 0 };
}

/** Thresholds, recorded in DECISIONS.md. */
export const DEGENERATE_Q = 1e-6;
export const SLIVER_Q = 0.1;
