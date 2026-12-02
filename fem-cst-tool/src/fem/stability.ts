/**
 * Rigid-body-mode check (spec 3.8). A 2D body has three rigid motions: translation in x, in y, and rotation.
 * The supports must remove all three for every connected piece of the mesh. We test this directly on the constrained
 * DOF set (before any matrix is factored) so the message can say in words which motion is still free.
 */
import type { Model } from '../model/types';

export interface FreeMotion {
  kind: 'translation' | 'rotation';
  text: string;
  /** For rotations: centre of rotation. For translations: direction. */
  at?: { x: number; y: number };
  dir?: { x: number; y: number };
}
export interface ComponentStability { nodes: number[]; freeMotions: FreeMotion[] }
export interface StabilityReport { stable: boolean; components: ComponentStability[]; messages: string[] }

function components(nNodes: number, elems: readonly (readonly [number, number, number])[]): number[][] {
  const parent = Array.from({ length: nNodes + 1 }, (_, i) => i);
  const find = (a: number): number => (parent[a] === a ? a : (parent[a] = find(parent[a])));
  const used = new Set<number>();
  for (const e of elems) { e.forEach(n => used.add(n)); parent[find(e[1])] = find(e[0]); parent[find(e[2])] = find(e[0]); }
  const groups = new Map<number, number[]>();
  [...used].sort((a, b) => a - b).forEach(n => { const r = find(n); (groups.get(r) ?? groups.set(r, []).get(r)!).push(n); });
  return [...groups.values()];
}

/** Null space of an m x 3 matrix by reduced row echelon form. Returns basis vectors (length 3). */
function nullSpace3(rows: number[][], tol = 1e-9): number[][] {
  const A = rows.map(r => r.slice());
  const piv: number[] = [];
  let r = 0;
  for (let c = 0; c < 3 && r < A.length; c++) {
    let p = -1, bv = tol;
    for (let i = r; i < A.length; i++) if (Math.abs(A[i][c]) > bv) { bv = Math.abs(A[i][c]); p = i; }
    if (p < 0) continue;
    [A[r], A[p]] = [A[p], A[r]];
    const d = A[r][c]; A[r] = A[r].map(v => v / d);
    for (let i = 0; i < A.length; i++) if (i !== r) { const f = A[i][c]; if (f) A[i] = A[i].map((v, k) => v - f * A[r][k]); }
    piv.push(c); r++;
  }
  const free = [0, 1, 2].filter(c => !piv.includes(c));
  return free.map(f => {
    const v = [0, 0, 0]; v[f] = 1;
    piv.forEach((pc, row) => { v[pc] = -A[row][f]; });
    return v;
  });
}

export function checkStability(m: Model, elems: readonly (readonly [number, number, number])[], constrained: ReadonlySet<number>): StabilityReport {
  const comps = components(m.nodes.length, elems);
  const out: ComponentStability[] = [];
  const messages: string[] = [];
  const nearNode = (x: number, y: number, L: number, nodes: number[]) => nodes.find(n => Math.hypot(m.nodes[n - 1].x - x, m.nodes[n - 1].y - y) < 1e-6 * L);
  comps.forEach((nodes, ci) => {
    const xc = nodes.reduce((s, n) => s + m.nodes[n - 1].x, 0) / nodes.length;
    const yc = nodes.reduce((s, n) => s + m.nodes[n - 1].y, 0) / nodes.length;
    const L = Math.max(1e-12, ...nodes.map(n => Math.hypot(m.nodes[n - 1].x - xc, m.nodes[n - 1].y - yc)));
    const rows: number[][] = [];
    for (const n of nodes) {
      const { x, y } = m.nodes[n - 1];
      if (constrained.has(2 * (n - 1))) rows.push([1, 0, -(y - yc) / L]);
      if (constrained.has(2 * (n - 1) + 1)) rows.push([0, 1, (x - xc) / L]);
    }
    const basis = nullSpace3(rows);
    const free: FreeMotion[] = basis.map(([a, b, c]) => {
      if (Math.abs(c) < 1e-9) {
        const len = Math.hypot(a, b);
        const dir = { x: a / len, y: b / len };
        const word = Math.abs(dir.y) < 1e-9 ? 'in x' : Math.abs(dir.x) < 1e-9 ? 'in y' : `along the direction (${dir.x.toFixed(3)}, ${dir.y.toFixed(3)})`;
        return { kind: 'translation', dir, text: `translate rigidly ${word}` };
      }
      const cc = c / L; // rotation rate
      const x0 = xc - b / cc, y0 = yc + a / cc;
      const nn = nearNode(x0, y0, L, nodes);
      return { kind: 'rotation', at: { x: x0, y: y0 }, text: `rotate rigidly about ${nn ? `node ${nn}` : `the point (${+x0.toPrecision(4)}, ${+y0.toPrecision(4)})`}` };
    });
    out.push({ nodes, freeMotions: free });
    if (free.length) {
      const piece = comps.length > 1 ? `The piece of the mesh containing node ${nodes[0]} ` : 'The model ';
      const list = free.map(f => f.text);
      const hints = free.map(f => (f.kind === 'translation' ? (f.dir!.y === 0 || Math.abs(f.dir!.y) < 1e-9 ? 'a support in x' : Math.abs(f.dir!.x) < 1e-9 ? 'a support in y' : 'supports in x and y') : 'a support in x or y at a node away from the centre of rotation'));
      const hint = [...new Set(hints)].join(' and ');
      messages.push(`${piece}can still ${list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] : list[0]}. Add ${hint} so it cannot move without deforming.${comps.length > 1 && ci === 0 ? ' (Separate pieces of mesh are checked one by one.)' : ''}`);
    }
  });
  return { stable: out.every(c => c.freeMotions.length === 0), components: out, messages };
}

/** The three rigid-body displacement fields of a body centred at (xc, yc): used by tests and by the explanation text. */
export function rigidModes(m: Pick<Model, 'nodes'>, xc = 0, yc = 0): number[][] {
  const tx: number[] = [], ty: number[] = [], rot: number[] = [];
  for (const n of m.nodes) { tx.push(1, 0); ty.push(0, 1); rot.push(-(n.y - yc), n.x - xc); }
  return [tx, ty, rot];
}
