import type { Analysis, ElementResult } from './analyze';
import { UNIT_INFO } from '../model/types';

export type QKey = 'sx' | 'sy' | 'txy' | 's1' | 's2' | 'vm' | 'ex' | 'ey' | 'gxy' | 'umag';
export interface Quantity { key: QKey; label: string; unit: (a: Analysis) => string; elem: (r: ElementResult, a: Analysis) => number; nodal?: (a: Analysis, n: number) => number }
const stress = (a: Analysis) => UNIT_INFO[a.model.units].stress;

export const QUANTITIES: Quantity[] = [
  { key: 'sx', label: 'σx', unit: stress, elem: r => r.sx },
  { key: 'sy', label: 'σy', unit: stress, elem: r => r.sy },
  { key: 'txy', label: 'τxy', unit: stress, elem: r => r.txy },
  { key: 's1', label: 'σ1 (max principal)', unit: stress, elem: r => r.pr.s1 },
  { key: 's2', label: 'σ2 (min principal)', unit: stress, elem: r => r.pr.s2 },
  { key: 'vm', label: 'σ von Mises', unit: stress, elem: r => r.vm },
  { key: 'ex', label: 'εx', unit: () => '(dimensionless)', elem: r => r.eps.ex },
  { key: 'ey', label: 'εy', unit: () => '(dimensionless)', elem: r => r.eps.ey },
  { key: 'gxy', label: 'γxy', unit: () => '(dimensionless)', elem: r => r.eps.gxy },
  { key: 'umag', label: '|u| displacement', unit: a => UNIT_INFO[a.model.units].length, elem: (r, a) => {
    const el = a.elements[r.e - 1]; let s = 0;
    for (let k = 0; k < 3; k++) s += Math.hypot(r.dLocal[2 * k], r.dLocal[2 * k + 1]);
    void el; return s / 3;
  }, nodal: (a, n) => Math.hypot(a.d[2 * (n - 1)], a.d[2 * n - 1]) },
];
export const quantityByKey = (k: QKey) => QUANTITIES.find(q => q.key === k)!;

/** Area-weighted nodal average of an element quantity (clearly an AVERAGE; the raw CST result is per element). */
export function nodalAverage(a: Analysis, q: Quantity): Float64Array {
  const N = a.model.nodes.length;
  const num = new Float64Array(N), den = new Float64Array(N);
  if (q.nodal) { for (let n = 1; n <= N; n++) num[n - 1] = q.nodal(a, n), den[n - 1] = 1; }
  else a.elements.forEach((el, i) => {
    const v = q.elem(a.results[i], a);
    for (const n of el.nodes) { num[n - 1] += v * el.shape.A; den[n - 1] += el.shape.A; }
  });
  return num.map((v, i) => (den[i] > 0 ? v / den[i] : 0));
}

const STOPS = ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725'];
const hex = (s: string) => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
export function viridis(t: number): string {
  const x = Math.min(1, Math.max(0, t)) * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(x)), f = x - i;
  const a = hex(STOPS[i]), b = hex(STOPS[i + 1]);
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',')})`;
}

/** Reverse Cuthill–McKee renumbering (bonus): returns new index (0-based) for each old node. */
export function rcmOrder(nNodes: number, elems: readonly (readonly number[])[]): number[] {
  const adj: Set<number>[] = Array.from({ length: nNodes }, () => new Set());
  for (const e of elems) for (const a of e) for (const b of e) if (a !== b) adj[a - 1].add(b - 1);
  const visited = new Array(nNodes).fill(false), order: number[] = [];
  const bySize = Array.from({ length: nNodes }, (_, i) => i).sort((x, y) => adj[x].size - adj[y].size || x - y);
  for (const s of bySize) {
    if (visited[s]) continue;
    visited[s] = true; const q = [s];
    while (q.length) {
      const v = q.shift()!; order.push(v);
      [...adj[v]].filter(w => !visited[w]).sort((x, y) => adj[x].size - adj[y].size || x - y).forEach(w => { visited[w] = true; q.push(w); });
    }
  }
  order.reverse();
  const newIndex = new Array(nNodes).fill(0);
  order.forEach((old, k) => (newIndex[old] = k));
  return newIndex;
}
export function halfBandwidth(elems: readonly (readonly number[])[]): number {
  let hb = 0;
  for (const e of elems) hb = Math.max(hb, 2 * (Math.max(...e) - Math.min(...e)) + 1);
  return hb;
}
