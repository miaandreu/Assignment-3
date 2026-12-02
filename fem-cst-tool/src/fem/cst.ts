/**
 * Pure CST element mathematics (Logan, Chapter 6). No model/UI knowledge: every function takes numbers.
 * The textbook notation i, j, m is used throughout; arrays of length 3 are ordered (i, j, m).
 */
import { Matrix } from '../linalg';
import type { AnalysisType } from '../model/types';

export interface Pt { x: number; y: number }

export interface ShapeCoeffs {
  /** 2A, signed (positive when i, j, m run counterclockwise). */
  A2: number;
  A: number;
  /** Logan Eq. 6.2.10 coefficients, cyclic in (i, j, m). */
  alpha: [number, number, number];
  beta: [number, number, number];
  gamma: [number, number, number];
}

/** Area (Eq. 6.2.9) and shape-function coefficients (Eq. 6.2.10). */
export function shapeCoeffs(p: readonly [Pt, Pt, Pt]): ShapeCoeffs {
  const [i, j, m] = p;
  const A2 = i.x * (j.y - m.y) + j.x * (m.y - i.y) + m.x * (i.y - j.y);
  return {
    A2, A: A2 / 2,
    alpha: [j.x * m.y - m.x * j.y, m.x * i.y - i.x * m.y, i.x * j.y - j.x * i.y],
    beta: [j.y - m.y, m.y - i.y, i.y - j.y],
    gamma: [m.x - j.x, i.x - m.x, j.x - i.x],
  };
}

/** Shape function values N_i, N_j, N_m at (x, y). */
export function shapeAt(s: ShapeCoeffs, x: number, y: number): [number, number, number] {
  return [0, 1, 2].map(k => (s.alpha[k] + s.beta[k] * x + s.gamma[k] * y) / s.A2) as [number, number, number];
}

/** The integer-ish part of [B] (without 1/2A), Eq. 6.2.34. */
export function bUnscaled(s: ShapeCoeffs): Matrix {
  return Matrix.fromRows([
    [s.beta[0], 0, s.beta[1], 0, s.beta[2], 0],
    [0, s.gamma[0], 0, s.gamma[1], 0, s.gamma[2]],
    [s.gamma[0], s.beta[0], s.gamma[1], s.beta[1], s.gamma[2], s.beta[2]],
  ]);
}
export const bMatrix = (s: ShapeCoeffs): Matrix => bUnscaled(s).scale(1 / s.A2);

export interface DInfo {
  D: Matrix;
  /** D = factor * base, e.g. E/(1-nu^2) * [[1, nu, 0], ...] */
  factor: number;
  base: Matrix;
}
/** Constitutive matrix: Eq. 6.1.8 (plane stress) or Eq. 6.1.11 (plane strain). */
export function dMatrix(type: AnalysisType, E: number, nu: number): DInfo {
  if (type === 'planeStress') {
    const factor = E / (1 - nu * nu);
    const base = Matrix.fromRows([[1, nu, 0], [nu, 1, 0], [0, 0, (1 - nu) / 2]]);
    return { D: base.scale(factor), factor, base };
  }
  const factor = E / ((1 + nu) * (1 - 2 * nu));
  const base = Matrix.fromRows([[1 - nu, nu, 0], [nu, 1 - nu, 0], [0, 0, (1 - 2 * nu) / 2]]);
  return { D: base.scale(factor), factor, base };
}

/** [k] = t A [B]^T [D] [B] (Eq. 6.5.3); also returns [B]^T[D] which Logan shows first. */
export function stiffness(t: number, A: number, B: Matrix, D: Matrix): { BtD: Matrix; k: Matrix } {
  const BtD = B.T().mul(D);
  return { BtD, k: BtD.mul(B).scale(t * A) };
}

export interface Principal { s1: number; s2: number; thetaP: number; tauMax: number; center: number; radius: number }
/** In-plane principal stresses and angle (Logan Eqs. 6.1.2, 6.1.3). thetaP is the angle from x to the sigma_1 direction, radians. */
export function principal(sx: number, sy: number, txy: number): Principal {
  const center = (sx + sy) / 2;
  const radius = Math.hypot((sx - sy) / 2, txy);
  return { s1: center + radius, s2: center - radius, thetaP: 0.5 * Math.atan2(2 * txy, sx - sy), tauMax: radius, center, radius };
}

/** von Mises from the x-y-z components (Eq. 6.5.37b). sz = 0 in plane stress; sz = nu(sx+sy) in plane strain. */
export function vonMises(sx: number, sy: number, sz: number, txy: number): number {
  return Math.sqrt(0.5 * ((sx - sy) ** 2 + (sy - sz) ** 2 + (sz - sx) ** 2) + 3 * txy * txy);
}

/**
 * Equivalent nodal forces of a linearly varying traction on an edge of length L and thickness t
 * (Eq. 6.3.7 evaluated with linear shape functions along the edge). Returns [force at node 1, force at node 2] for one component.
 */
export function edgeEquivalent(t: number, L: number, p1: number, p2: number): [number, number] {
  return [(t * L * (2 * p1 + p2)) / 6, (t * L * (p1 + 2 * p2)) / 6];
}
/** Body force: each node of the triangle gets b t A / 3. */
export const bodyEquivalent = (b: number, t: number, A: number) => (b * t * A) / 3;
