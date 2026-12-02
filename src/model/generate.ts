import { triGeom } from './geometry';
import type { ElementDef, NodeDef } from './types';

export type Diagonal = '/' | '\\' | 'alternating' | 'cross';
export interface RectParams { x0: number; y0: number; Lx: number; Ly: number; nx: number; ny: number; diagonal: Diagonal }

/**
 * Rectangle mesh generator (a helper, not a limit: the result is an ordinary editable list of nodes and elements).
 * Nodes are numbered along the SHORTER number of divisions first, which keeps the stiffness matrix bandwidth small.
 * Elements come out counterclockwise.
 */
export function generateRect(p: RectParams, mat = 0): { nodes: NodeDef[]; elements: ElementDef[]; id: (i: number, j: number) => number; centers: (i: number, j: number) => number } {
  const { nx, ny } = p;
  const nodes: NodeDef[] = [];
  const alongX = nx <= ny; // number along x first when x has fewer divisions
  const nI = nx + 1, nJ = ny + 1;
  const id = (i: number, j: number) => (alongX ? j * nI + i : i * nJ + j) + 1;
  const total = nI * nJ;
  for (let k = 0; k < total; k++) nodes.push({ x: 0, y: 0 });
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) nodes[id(i, j) - 1] = { x: p.x0 + (p.Lx * i) / nx, y: p.y0 + (p.Ly * j) / ny };
  const elements: ElementDef[] = [];
  const centerBase = total;
  const centers = (i: number, j: number) => centerBase + j * nx + i + 1;
  const push = (a: number, b: number, c: number) => {
    const nn: [number, number, number] = [a, b, c];
    if (triGeom({ nodes }, nn).A2 < 0) nn.splice(1, 2, c, b);
    elements.push({ nodes: nn, mat });
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1);
    const diag = p.diagonal === 'alternating' ? ((i + j) % 2 === 0 ? '/' : '\\') : p.diagonal;
    if (diag === '/') { push(a, b, c); push(a, c, d); }
    else if (diag === '\\') { push(a, b, d); push(b, c, d); }
    else {
      const m = nodes.length + 1;
      nodes.push({ x: p.x0 + (p.Lx * (i + 0.5)) / nx, y: p.y0 + (p.Ly * (j + 0.5)) / ny });
      push(a, b, m); push(b, c, m); push(c, d, m); push(d, a, m);
    }
  }
  return { nodes, elements, id, centers };
}
