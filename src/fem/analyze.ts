/**
 * The CST analysis pipeline. `analyze(model)` is a pure function: identical input gives identical output.
 * Every intermediate quantity the walkthrough shows is kept in the result object (nothing is recomputed in the UI).
 */
import { BandedSym, choleskyBandedSolve, gaussSolve, invert, Matrix, type GaussTrace } from '../linalg';
import { idArray } from '../model/dof';
import { triGeom } from '../model/geometry';
import type { Material, Model } from '../model/types';
import { validateModel, hasErrors, type Issue } from '../model/validate';
import { bMatrix, bodyEquivalent, bUnscaled, dMatrix, edgeEquivalent, principal, shapeCoeffs, stiffness, vonMises, type DInfo, type Principal, type ShapeCoeffs } from './cst';
import { checkStability, type StabilityReport } from './stability';

/** Largest number of free DOFs for which the full hand-style Gaussian elimination is recorded. Beyond this a banded solver is used. */
export const GAUSS_TRACE_MAX = 60;
/** Largest ndof for which a dense global [K] is built for display. */
export const DENSE_K_MAX = 400;
/** Largest number of free DOFs for which [K]^-1 is displayed. */
export const INVERSE_MAX = 12;

export interface ElementData {
  /** 1-based element number */
  e: number;
  entered: [number, number, number];
  nodes: [number, number, number];
  reordered: boolean;
  pts: { x: number; y: number }[];
  shape: ShapeCoeffs;
  Bint: Matrix; // integer-ish part of B
  B: Matrix;
  mat: Material;
  t: number;
  D: DInfo;
  BtD: Matrix;
  k: Matrix;
  ids: number[]; // 0-based global DOFs, order u_i v_i u_j v_j u_m v_m
  q: number;
}

export interface EdgeLoadData {
  index: number; // 1-based
  element: number;
  /** nodes in the order the user gave them */
  n1: number; n2: number;
  L: number; t: number;
  /** outward unit normal and tangent (tangent = normal rotated +90 deg) */
  normal: [number, number]; tangent: [number, number];
  /** traction components in global x,y at n1 and n2 */
  p1: [number, number]; p2: [number, number];
  uniform: boolean;
  mode: 'global' | 'normal';
  raw: { a1: number; b1: number; a2: number; b2: number };
  f1: [number, number]; f2: [number, number];
  resultant: [number, number];
}
export interface BodyData { element: number; xb: number; yb: number; t: number; A: number; fx: number; fy: number; weight: [number, number] }
export interface FSource { dof: number; kind: 'nodal' | 'edge' | 'body'; label: string; value: number }

export interface Strain { ex: number; ey: number; gxy: number; ez: number }
export interface ElementResult {
  e: number;
  dLocal: number[];
  eps: Strain;
  sx: number; sy: number; txy: number; sz: number;
  pr: Principal;
  vm: number;
}
export interface Reaction { dof: number; value: number; terms: { col: number; k: number; d: number }[]; Fc: number }
export interface Equilibrium { sumRx: number; sumRy: number; sumFx: number; sumFy: number; resx: number; resy: number; ok: boolean }

export interface Analysis {
  model: Model;
  issues: Issue[];
  /** false when the input has errors; nothing below is filled in */
  valid: boolean;
  notices: string[];
  ndof: number;
  elements: ElementData[];
  K: BandedSym;
  /** half-bandwidth in DOFs */
  halfBand: number;
  Kdense: Matrix | null;
  F: Float64Array;
  fSources: FSource[];
  nodalLoadTotals: { dof: number; value: number }[];
  edgeLoads: EdgeLoadData[];
  bodyLoads: BodyData[];
  /** per-element equivalent load vectors (edge + body), 6 entries, order of ids */
  elementLoadVectors: Float64Array[];
  constrained: { dof: number; value: number; ignoredNode: boolean }[];
  free: number[];
  stability: StabilityReport;
  solved: boolean;
  solveMethod: 'gauss-trace' | 'banded-cholesky' | 'none';
  trace: GaussTrace | null;
  Kinv: Matrix | null;
  /** F_f - K_fc d_c (what is actually solved) */
  rhs: number[];
  /** the K_fc d_c part moved to the right-hand side, per free DOF (all zero without prescribed displacements) */
  shift: number[];
  hasPrescribed: boolean;
  d: Float64Array;
  reactions: Reaction[];
  equilibrium: Equilibrium | null;
  results: ElementResult[];
  failure: string | null;
}


function emptyAnalysis(model: Model, issues: Issue[]): Analysis {
  return {
    model, issues, valid: false, notices: [], ndof: 2 * model.nodes.length, elements: [], K: new BandedSym(0, 0), halfBand: 0, Kdense: null,
    F: new Float64Array(0), fSources: [], nodalLoadTotals: [], edgeLoads: [], bodyLoads: [], elementLoadVectors: [], constrained: [], free: [],
    stability: { stable: true, components: [], messages: [] }, solved: false, solveMethod: 'none', trace: null, Kinv: null, rhs: [], shift: [], hasPrescribed: false,
    d: new Float64Array(0), reactions: [], equilibrium: null, results: [], failure: null,
  };
}

export function analyze(input: Model): Analysis {
  const issues = validateModel(input);
  if (hasErrors(issues)) return emptyAnalysis(input, issues);
  const model = input;
  const out = emptyAnalysis(model, issues);
  out.valid = true;
  const N = model.nodes.length, ndof = 2 * N;
  out.ndof = ndof;

  // ---- 1. elements: CCW fix, geometry, B, D, k ----
  let hb = 0;
  model.elements.forEach((el, idx) => {
    const e = idx + 1;
    const entered = [...el.nodes] as [number, number, number];
    let nodes = [...el.nodes] as [number, number, number];
    let reordered = false;
    if (triGeom(model, nodes).A2 < 0) { nodes = [nodes[0], nodes[2], nodes[1]]; reordered = true; }
    if (reordered) out.notices.push(`Element ${e} was entered clockwise as (${entered.join(', ')}). Its nodes were reordered to counterclockwise (${nodes.join(', ')}) so that the area comes out positive (Logan convention).`);
    const pts = nodes.map(n => model.nodes[n - 1]);
    const shape = shapeCoeffs([pts[0], pts[1], pts[2]]);
    const mat = model.materials[el.mat];
    const t = el.t ?? model.t;
    const D = dMatrix(model.analysis, mat.E, mat.nu);
    const B = bMatrix(shape);
    const { BtD, k } = stiffness(t, shape.A, B, D.D);
    const ids = idArray(nodes);
    hb = Math.max(hb, Math.max(...ids) - Math.min(...ids));
    out.elements.push({ e, entered, nodes, reordered, pts, shape, Bint: bUnscaled(shape), B, mat, t, D, BtD, k, ids, q: triGeom(model, nodes).q });
  });
  out.halfBand = hb;

  // ---- 2. assembly ----
  const K = new BandedSym(ndof, hb);
  for (const el of out.elements)
    for (let a = 0; a < 6; a++) for (let b = a; b < 6; b++) {
      const ia = el.ids[a], ib = el.ids[b];
      K.add(Math.min(ia, ib), Math.max(ia, ib), el.k.get(a, b));
    }
  out.K = K;
  if (ndof <= DENSE_K_MAX) {
    const Kd = new Matrix(ndof, ndof);
    for (let i = 0; i < ndof; i++) for (let j = Math.max(0, i - hb); j <= Math.min(ndof - 1, i + hb); j++) Kd.set(i, j, K.get(i, j));
    out.Kdense = Kd;
  }

  // ---- 3. loads ----
  const F = new Float64Array(ndof);
  const src = out.fSources;
  const addF = (dof: number, kind: FSource['kind'], label: string, value: number) => { F[dof] += value; src.push({ dof, kind, label, value }); };
  out.elementLoadVectors = out.elements.map(() => new Float64Array(6));
  const nodalTot = new Map<number, number>();
  for (const l of model.nodalLoads) for (const [c, v] of [[0, l.fx], [1, l.fy]] as const) {
    if (v === 0) continue;
    const dof = 2 * (l.node - 1) + c;
    addF(dof, 'nodal', `applied nodal load at node ${l.node}`, v);
    nodalTot.set(dof, (nodalTot.get(dof) ?? 0) + v);
  }
  out.nodalLoadTotals = [...nodalTot].map(([dof, value]) => ({ dof, value })).sort((a, b) => a.dof - b.dof);

  model.edgeLoads.forEach((l, k) => {
    const el = out.elements.find(x => x.nodes.includes(l.n1) && x.nodes.includes(l.n2))!;
    const p1n = model.nodes[l.n1 - 1], p2n = model.nodes[l.n2 - 1];
    const dx = p2n.x - p1n.x, dy = p2n.y - p1n.y, L = Math.hypot(dx, dy);
    // CCW traversal of this edge inside the element decides which side is outside
    const pos = (n: number) => el.nodes.indexOf(n);
    const forward = (pos(l.n1) + 1) % 3 === pos(l.n2); // n1 -> n2 follows i->j->m->i
    const sgn = forward ? 1 : -1;
    const normal: [number, number] = [(sgn * dy) / L, (-sgn * dx) / L];
    const tangent: [number, number] = [-normal[1], normal[0]];
    const comp = (a: number, b: number): [number, number] => (l.mode === 'global' ? [a, b] : [a * normal[0] + b * tangent[0], a * normal[1] + b * tangent[1]]);
    const p1 = comp(l.a1, l.b1), p2 = comp(l.a2, l.b2);
    const [f1x, f2x] = edgeEquivalent(el.t, L, p1[0], p2[0]);
    const [f1y, f2y] = edgeEquivalent(el.t, L, p1[1], p2[1]);
    const data: EdgeLoadData = {
      index: k + 1, element: el.e, n1: l.n1, n2: l.n2, L, t: el.t, normal, tangent, p1, p2,
      uniform: l.a1 === l.a2 && l.b1 === l.b2, mode: l.mode, raw: { a1: l.a1, b1: l.b1, a2: l.a2, b2: l.b2 },
      f1: [f1x, f1y], f2: [f2x, f2y], resultant: [f1x + f2x, f1y + f2y],
    };
    out.edgeLoads.push(data);
    const vec = out.elementLoadVectors[el.e - 1];
    for (const [n, f] of [[l.n1, data.f1], [l.n2, data.f2]] as const) {
      const loc = el.nodes.indexOf(n);
      for (let c = 0; c < 2; c++) {
        if (f[c] === 0) continue;
        vec[2 * loc + c] += f[c];
        addF(2 * (n - 1) + c, 'edge', `edge load ${k + 1} on element ${el.e}`, f[c]);
      }
    }
  });

  const { xb, yb } = model.bodyForce;
  if (xb !== 0 || yb !== 0) {
    for (const el of out.elements) {
      const fx = bodyEquivalent(xb, el.t, el.shape.A), fy = bodyEquivalent(yb, el.t, el.shape.A);
      out.bodyLoads.push({ element: el.e, xb, yb, t: el.t, A: el.shape.A, fx, fy, weight: [3 * fx, 3 * fy] });
      el.nodes.forEach((n, loc) => {
        if (fx !== 0) { addF(2 * (n - 1), 'body', `body force from element ${el.e}`, fx); out.elementLoadVectors[el.e - 1][2 * loc] += fx; }
        if (fy !== 0) { addF(2 * (n - 1) + 1, 'body', `body force from element ${el.e}`, fy); out.elementLoadVectors[el.e - 1][2 * loc + 1] += fy; }
      });
    }
  }
  out.F = F;

  // ---- 4. boundary conditions ----
  const cmap = new Map<number, { value: number; ignored: boolean }>();
  for (const s of model.supports) {
    if (s.ux) cmap.set(2 * (s.node - 1), { value: s.dx ?? 0, ignored: false });
    if (s.uy) cmap.set(2 * (s.node - 1) + 1, { value: s.dy ?? 0, ignored: false });
  }
  const connected = new Set(out.elements.flatMap(e => e.nodes));
  for (let n = 1; n <= N; n++) if (!connected.has(n)) { cmap.set(2 * (n - 1), { value: 0, ignored: true }); cmap.set(2 * (n - 1) + 1, { value: 0, ignored: true }); }
  out.constrained = [...cmap].sort((a, b) => a[0] - b[0]).map(([dof, v]) => ({ dof, value: v.value, ignoredNode: v.ignored }));
  out.free = Array.from({ length: ndof }, (_, i) => i).filter(i => !cmap.has(i));
  out.hasPrescribed = out.constrained.some(c => c.value !== 0 && !c.ignoredNode);

  out.stability = checkStability(model, out.elements.map(e => e.nodes), new Set(cmap.keys()));
  if (!out.stability.stable) { out.failure = out.stability.messages.join(' '); return out; }

  // ---- 5. solve ----
  const d = new Float64Array(ndof);
  for (const [dof, v] of cmap) d[dof] = v.value;
  const free = out.free, nf = free.length;
  const fIndex = new Map<number, number>(); free.forEach((g, i) => fIndex.set(g, i));
  const shift = free.map(g => { let s = 0; for (const [c, v] of cmap) if (v.value !== 0 && Math.abs(c - g) <= hb) s += K.get(g, c) * v.value; return s; });
  const rhs = free.map((g, i) => F[g] - shift[i]);
  out.shift = shift; out.rhs = rhs;

  if (nf > 0) {
    if (nf <= GAUSS_TRACE_MAX) {
      const Kff = new Matrix(nf, nf);
      for (let i = 0; i < nf; i++) for (let j = 0; j < nf; j++) Kff.set(i, j, K.get(free[i], free[j]));
      const trace = gaussSolve(Kff, rhs, 12);
      out.trace = trace;
      if (trace.singularAtColumn !== null) {
        out.failure = `The reduced stiffness matrix is singular (zero pivot at ${['u', 'v'][free[trace.singularAtColumn] % 2]}${Math.floor(free[trace.singularAtColumn] / 2) + 1}). The model is a mechanism somewhere near node ${Math.floor(free[trace.singularAtColumn] / 2) + 1}: check that triangles share edges, not only corner nodes, and that the supports hold every piece of the mesh.`;
        return out;
      }
      free.forEach((g, i) => (d[g] = trace.x[i]));
      out.solveMethod = 'gauss-trace';
      if (nf <= INVERSE_MAX) out.Kinv = invert(Kff);
    } else {
      let hbf = 0;
      for (const el of out.elements) { const f = el.ids.filter(g => fIndex.has(g)).map(g => fIndex.get(g)!); if (f.length) hbf = Math.max(hbf, Math.max(...f) - Math.min(...f)); }
      const Kb = new BandedSym(nf, hbf);
      for (let i = 0; i < nf; i++) for (let j = i; j < nf && j - i <= hbf; j++) { const v = K.get(free[i], free[j]); if (v !== 0) Kb.add(i, j, v); }
      const r = choleskyBandedSolve(Kb, rhs);
      if ('failedAt' in r) {
        const g = free[r.failedAt];
        out.failure = `The reduced stiffness matrix is singular (zero pivot at ${g % 2 === 0 ? 'u' : 'v'}${Math.floor(g / 2) + 1}). The model is a mechanism somewhere near node ${Math.floor(g / 2) + 1}: check that triangles share edges, not only corner nodes, and that the supports hold every piece of the mesh.`;
        return out;
      }
      free.forEach((g, i) => (d[g] = r.x[i]));
      out.solveMethod = 'banded-cholesky';
    }
  } else out.solveMethod = 'gauss-trace';
  out.d = d;

  // ---- 6. reactions & equilibrium (from the ORIGINAL equations) ----
  let sRx = 0, sRy = 0;
  for (const c of out.constrained) {
    if (c.ignoredNode) continue;
    const terms: Reaction['terms'] = [];
    let s = 0;
    for (let j = Math.max(0, c.dof - hb); j <= Math.min(ndof - 1, c.dof + hb); j++) {
      const kij = K.get(c.dof, j);
      if (kij !== 0) { terms.push({ col: j, k: kij, d: d[j] }); s += kij * d[j]; }
    }
    const value = s - F[c.dof];
    out.reactions.push({ dof: c.dof, value, terms, Fc: F[c.dof] });
    if (c.dof % 2 === 0) sRx += value; else sRy += value;
  }
  let sFx = 0, sFy = 0;
  for (let i = 0; i < ndof; i++) if (i % 2 === 0) sFx += F[i]; else sFy += F[i];
  const scale = Math.max(1, ...Array.from(F, Math.abs));
  const resx = sRx + sFx, resy = sRy + sFy;
  out.equilibrium = { sumRx: sRx, sumRy: sRy, sumFx: sFx, sumFy: sFy, resx, resy, ok: Math.abs(resx) < 1e-8 * scale && Math.abs(resy) < 1e-8 * scale };

  // ---- 7. strains, stresses ----
  out.results = out.elements.map(el => {
    const dLocal = el.ids.map(g => d[g]);
    const eps = el.B.mulVec(dLocal);
    const s = el.D.D.mulVec(eps);
    const nu = el.mat.nu, E = el.mat.E;
    const ps = model.analysis === 'planeStress';
    const sz = ps ? 0 : nu * (s[0] + s[1]);
    const ez = ps ? (-nu * (s[0] + s[1])) / E : 0;
    return { e: el.e, dLocal, eps: { ex: eps[0], ey: eps[1], gxy: eps[2], ez }, sx: s[0], sy: s[1], txy: s[2], sz, pr: principal(s[0], s[1], s[2]), vm: vonMises(s[0], s[1], sz, s[2]) };
  });
  out.solved = true;
  return out;
}

export const nodeDisp = (a: Analysis, n: number): [number, number] => [a.d[2 * (n - 1)], a.d[2 * (n - 1) + 1]];
