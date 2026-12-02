import type { Model } from './types';
import { UNIT_INFO } from './types';
import { DEGENERATE_Q, SLIVER_Q, triGeom } from './geometry';

export type Severity = 'error' | 'warning' | 'info';
export interface Issue {
  severity: Severity;
  code: string;
  message: string;
  /** Optional pointers so the UI can highlight the offender. */
  node?: number;
  element?: number;
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Overlap test for two triangles: interiors intersect (touching edges/vertices do not count). */
function trianglesOverlap(a: [number, number][], b: [number, number][], tol: number): boolean {
  for (const T of [a, b]) {
    for (let i = 0; i < 3; i++) {
      const p = T[i], q = T[(i + 1) % 3];
      const nx = q[1] - p[1], ny = p[0] - q[0];
      const len = Math.hypot(nx, ny) || 1;
      const proj = (P: [number, number][]) => P.map(v => (v[0] * nx + v[1] * ny) / len);
      const pa = proj(a), pb = proj(b);
      if (Math.max(...pa) <= Math.min(...pb) + tol || Math.max(...pb) <= Math.min(...pa) + tol) return false;
    }
  }
  return true;
}

/**
 * Input validation (spec 3.8). Returns every problem found; `errors` block the analysis, warnings do not.
 * Clockwise elements are NOT an issue here: the analysis reorders them and reports an info notice.
 */
export function validateModel(m: Model): Issue[] {
  const out: Issue[] = [];
  const add = (severity: Severity, code: string, message: string, extra: Partial<Issue> = {}) => out.push({ severity, code, message, ...extra });
  const N = m.nodes.length;

  if (N === 0) add('error', 'no-nodes', 'The model has no nodes yet. Add nodes in the Nodes table, click on the canvas, or use the mesh generator.');
  if (m.elements.length === 0) add('error', 'no-elements', 'The model has no elements yet. Pick three nodes to make a triangle (Elements table or click-to-add), or use the mesh generator.');

  m.nodes.forEach((n, i) => { if (!finite(n.x) || !finite(n.y)) add('error', 'bad-coord', `Node ${i + 1} has a coordinate that is not a number.`, { node: i + 1 }); });

  // duplicate nodes
  const seen = new Map<string, number>();
  m.nodes.forEach((n, i) => {
    if (!finite(n.x) || !finite(n.y)) return;
    const key = `${Math.round(n.x * 1e9) / 1e9},${Math.round(n.y * 1e9) / 1e9}`;
    const prev = seen.get(key);
    if (prev !== undefined) add('error', 'duplicate-node', `Nodes ${prev} and ${i + 1} are at the same location (${n.x}, ${n.y}). Merge them, or elements will not be connected through them.`, { node: i + 1 });
    else seen.set(key, i + 1);
  });

  // materials
  if (m.materials.length === 0) add('error', 'no-material', 'Define at least one material.');
  const [elo, ehi] = UNIT_INFO[m.units].eRange;
  m.materials.forEach((mat, i) => {
    const nm = `Material ${i + 1} (${mat.name})`;
    if (!finite(mat.E) || mat.E <= 0) add('error', 'bad-E', `${nm}: Young's modulus E must be positive.`);
    else if (mat.E < elo || mat.E > ehi) add('warning', 'implausible-E', `${nm}: E = ${mat.E} looks unusual for ${UNIT_INFO[m.units].label} (typical metals are between ${elo.toExponential(0)} and ${ehi.toExponential(0)} ${UNIT_INFO[m.units].stress}). Check your units.`);
    if (!finite(mat.nu) || mat.nu <= -1 || mat.nu >= 0.5) add('error', 'bad-nu', `${nm}: Poisson's ratio must be between -1 and 0.5 (it is ${mat.nu}).`);
    else if (m.analysis === 'planeStrain' && mat.nu > 0.45) add('warning', 'nu-near-half', `${nm}: ν = ${mat.nu} is close to 0.5. In plane strain the factor 1/(1−2ν) blows up (nearly incompressible), so the equations become ill-conditioned.`);
  });
  if (!finite(m.t) || m.t <= 0) add('error', 'bad-t', 'Thickness t must be positive.');
  else if (m.analysis === 'planeStrain' && m.t !== 1) add('info', 't-planestrain', `Plane strain with t = ${m.t}: results are for a slice ${m.t} ${UNIT_INFO[m.units].length} thick (stresses are unaffected; forces and stiffness scale with t). The usual choice is unit thickness, t = 1.`);

  // elements
  const used = new Array(N + 1).fill(false);
  const geomOk: boolean[] = [];
  m.elements.forEach((el, k) => {
    const e = k + 1;
    const [a, b, c] = el.nodes;
    let ok = true;
    for (const n of el.nodes) {
      if (!Number.isInteger(n) || n < 1 || n > N) { add('error', 'missing-node', `Element ${e} refers to node ${n}, which does not exist (there are ${N} nodes).`, { element: e }); ok = false; }
    }
    if (ok && (a === b || b === c || a === c)) { add('error', 'repeated-node', `Element ${e} lists the same node twice (${a}, ${b}, ${c}). A triangle needs three different nodes.`, { element: e }); ok = false; }
    if (!Number.isInteger(el.mat) || el.mat < 0 || el.mat >= m.materials.length) { add('error', 'bad-material-ref', `Element ${e} uses a material that is not defined.`, { element: e }); }
    if (el.t !== undefined && (!finite(el.t) || el.t <= 0)) add('error', 'bad-t', `Element ${e}: thickness must be positive.`, { element: e });
    if (ok) {
      for (const n of el.nodes) used[n] = true;
      const g = triGeom(m, el.nodes);
      if (!(g.q > DEGENERATE_Q)) { add('error', 'degenerate', `Element ${e} (nodes ${a}, ${b}, ${c}) is degenerate: its area is zero or nearly zero, so its three nodes are collinear (or on top of each other). Move a node or remove the element.`, { element: e }); ok = false; }
      else if (g.q < SLIVER_Q) add('warning', 'sliver', `Element ${e} is a thin sliver (quality ${g.q.toFixed(3)}; aspect ratio about ${(1 / g.q).toFixed(0)}:1). CST elements lose accuracy when long and thin; consider a better mesh.`, { element: e });
    }
    geomOk.push(ok);
  });
  for (let n = 1; n <= N; n++) if (!used[n] && m.elements.length > 0) add('warning', 'unconnected-node', `Node ${n} is not part of any element. It has no stiffness, so it is held at zero displacement and ignored.`, { node: n });

  // overlapping elements (bonus), bounding-box prefiltered
  if (m.elements.length <= 4000) {
    const tris = m.elements.map((el, k) => geomOk[k] ? el.nodes.map(n => [m.nodes[n - 1].x, m.nodes[n - 1].y] as [number, number]) : null);
    const bb = tris.map(t => t && { x0: Math.min(...t.map(p => p[0])), x1: Math.max(...t.map(p => p[0])), y0: Math.min(...t.map(p => p[1])), y1: Math.max(...t.map(p => p[1])) });
    let found = 0;
    outer: for (let i = 0; i < tris.length; i++) {
      const a = bb[i]; if (!a) continue;
      for (let j = i + 1; j < tris.length; j++) {
        const b = bb[j]; if (!b) continue;
        if (a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0) continue;
        const tol = 1e-9 * Math.max(a.x1 - a.x0, a.y1 - a.y0, 1e-12);
        if (trianglesOverlap(tris[i]!, tris[j]!, tol)) {
          add('warning', 'overlap', `Elements ${i + 1} and ${j + 1} overlap. A valid mesh has triangles that only share edges or corners.`, { element: i + 1 });
          if (++found >= 5) break outer;
        }
      }
    }
  }

  // supports
  m.supports.forEach(s => {
    if (!Number.isInteger(s.node) || s.node < 1 || s.node > N) add('error', 'support-node', `A support refers to node ${s.node}, which does not exist.`);
    if (!s.ux && !s.uy) add('warning', 'support-empty', `The support at node ${s.node} restrains nothing (neither u nor v is ticked).`, { node: s.node });
    for (const [flag, v, nm] of [[s.ux, s.dx, 'u'], [s.uy, s.dy, 'v']] as const) if (flag && v !== undefined && !finite(v)) add('error', 'bad-prescribed', `Prescribed ${nm} at node ${s.node} is not a number.`, { node: s.node });
  });
  const dupSup = new Map<number, number>();
  m.supports.forEach(s => dupSup.set(s.node, (dupSup.get(s.node) ?? 0) + 1));
  dupSup.forEach((c, n) => { if (c > 1) add('error', 'support-dup', `Node ${n} has ${c} support entries; keep just one.`, { node: n }); });

  // loads
  m.nodalLoads.forEach(l => {
    if (!Number.isInteger(l.node) || l.node < 1 || l.node > N) add('error', 'load-node', `A nodal load refers to node ${l.node}, which does not exist.`);
    else if (!finite(l.fx) || !finite(l.fy)) add('error', 'load-nan', `The nodal load at node ${l.node} has a value that is not a number.`, { node: l.node });
  });
  m.edgeLoads.forEach((l, k) => {
    const nm = `Edge load ${k + 1} (nodes ${l.n1}–${l.n2})`;
    if (![l.n1, l.n2].every(n => Number.isInteger(n) && n >= 1 && n <= N)) { add('error', 'edge-node', `${nm} refers to a node that does not exist.`); return; }
    if (![l.a1, l.b1, l.a2, l.b2].every(finite)) { add('error', 'load-nan', `${nm} has a value that is not a number.`); return; }
    const owners = m.elements.filter(el => el.nodes.includes(l.n1) && el.nodes.includes(l.n2) && l.n1 !== l.n2);
    if (owners.length === 0) add('error', 'edge-not-edge', `${nm}: nodes ${l.n1} and ${l.n2} are not two corners of one triangle, so this is not an element edge. Edge loads must sit on an edge of the mesh; nothing was applied.`);
    else if (owners.length > 1) add('warning', 'edge-interior', `${nm} is an interior edge shared by ${owners.length} elements. Surface tractions normally act on the boundary; the load is applied once, using element ${m.elements.indexOf(owners[0]) + 1}.`);
  });
  if (!finite(m.bodyForce.xb) || !finite(m.bodyForce.yb)) add('error', 'body-nan', 'Body force components must be numbers.');
  return out;
}

export const hasErrors = (issues: Issue[]) => issues.some(i => i.severity === 'error');
