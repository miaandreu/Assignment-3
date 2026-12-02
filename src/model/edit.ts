import { rcmOrder } from '../fem/quantities';
import type { Model } from './types';

/** Delete node n (1-based). Elements and loads that used it are removed; later node numbers shift down by one. */
export function deleteNode(m: Model, n: number): Model {
  const shift = (k: number) => (k > n ? k - 1 : k);
  return {
    ...m,
    nodes: m.nodes.filter((_, i) => i + 1 !== n),
    elements: m.elements.filter(e => !e.nodes.includes(n)).map(e => ({ ...e, nodes: e.nodes.map(shift) as [number, number, number] })),
    supports: m.supports.filter(s => s.node !== n).map(s => ({ ...s, node: shift(s.node) })),
    nodalLoads: m.nodalLoads.filter(l => l.node !== n).map(l => ({ ...l, node: shift(l.node) })),
    edgeLoads: m.edgeLoads.filter(l => l.n1 !== n && l.n2 !== n).map(l => ({ ...l, n1: shift(l.n1), n2: shift(l.n2) })),
  };
}

/** Apply a node permutation (newIndex[old0] = new0) to every reference in the model. */
export function renumberNodes(m: Model, newIndex: number[]): Model {
  const map = (n: number) => newIndex[n - 1] + 1;
  const nodes = new Array(m.nodes.length);
  m.nodes.forEach((p, i) => (nodes[newIndex[i]] = p));
  return {
    ...m, nodes,
    elements: m.elements.map(e => ({ ...e, nodes: e.nodes.map(map) as [number, number, number] })),
    supports: m.supports.map(s => ({ ...s, node: map(s.node) })),
    nodalLoads: m.nodalLoads.map(l => ({ ...l, node: map(l.node) })),
    edgeLoads: m.edgeLoads.map(l => ({ ...l, n1: map(l.n1), n2: map(l.n2) })),
  };
}
export const renumberRCM = (m: Model) => renumberNodes(m, rcmOrder(m.nodes.length, m.elements.map(e => e.nodes)));
