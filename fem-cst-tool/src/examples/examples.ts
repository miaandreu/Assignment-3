import { generateRect } from '../model/generate';
import { emptyModel, type EdgeLoad, type Model } from '../model/types';

export interface Example { id: string; title: string; blurb: string; build: () => Model }

const plate = (over: Partial<Model>): Model => ({
  ...emptyModel(),
  units: 'lb-in', t: 1,
  materials: [{ name: 'Steel', E: 30e6, nu: 0.3 }],
  nodes: [{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 20, y: 10 }, { x: 20, y: 0 }],
  elements: [{ nodes: [1, 3, 2], mat: 0 }, { nodes: [1, 4, 3], mat: 0 }],
  supports: [{ node: 1, ux: true, uy: true }, { node: 2, ux: true, uy: true }],
  ...over,
});
const nodal5000 = [{ node: 3, fx: 5000, fy: 0 }, { node: 4, fx: 5000, fy: 0 }];
const traction: EdgeLoad = { n1: 4, n2: 3, mode: 'global', a1: 1000, b1: 0, a2: 1000, b2: 0 };

export const EXAMPLES: Example[] = [
  { id: 'A', title: 'A. Plane stress: Logan Example 6.2', blurb: 'Two-element plate, nodal loads exactly as in the textbook. Compare every number with Logan §6.5.',
    build: () => plate({ name: 'A. Plane stress (Logan Example 6.2)', analysis: 'planeStress', nodalLoads: nodal5000 }) },
  { id: "A'", title: "A′. Same plate, load entered as an edge traction", blurb: 'Uniform px = 1000 psi on edge 4–3. Produces the same 5000 lb nodal forces, so the answer is identical to A.',
    build: () => plate({ name: "A′. Plane stress, edge traction", analysis: 'planeStress', edgeLoads: [traction] }) },
  { id: 'B', title: 'B. Plane strain: same plate', blurb: 'Same geometry and loads as A but plane strain (εz = 0, unit thickness). Stiffer, and σz ≠ 0.',
    build: () => plate({ name: 'B. Plane strain (same plate)', analysis: 'planeStrain', edgeLoads: [traction] }) },
  { id: 'C', title: 'C. Plane stress plus self-weight', blurb: 'Example A with a body force Yb = −0.2836 lb/in³ (steel ρg): each node gets 9.453 lb downward.',
    build: () => plate({ name: 'C. Plane stress + body force', analysis: 'planeStress', nodalLoads: nodal5000, bodyForce: { xb: 0, yb: -0.2836 } }) },
  { id: 'D', title: 'D. Finer mesh of the same plate (8×4)', blurb: 'Generated 8×4 cell mesh of the 20×10 plate (64 elements). Shows convergence toward σx ≈ 1000 psi and u ≈ 670×10⁻⁶ in.',
    build: () => {
      const g = generateRect({ x0: 0, y0: 0, Lx: 20, Ly: 10, nx: 8, ny: 4, diagonal: 'alternating' });
      const supports = []; const edge: EdgeLoad[] = [];
      for (let j = 0; j <= 4; j++) supports.push({ node: g.id(0, j), ux: true, uy: true });
      for (let j = 0; j < 4; j++) edge.push({ n1: g.id(8, j), n2: g.id(8, j + 1), mode: 'global', a1: 1000, b1: 0, a2: 1000, b2: 0 });
      return plate({ name: 'D. Finer mesh 8×4', analysis: 'planeStress', nodes: g.nodes, elements: g.elements, supports, edgeLoads: edge });
    } },
  { id: 'E', title: 'E. L-bracket (plane strain, mixed loads)', blurb: 'Non-rectangular L-shaped bracket, 128 elements: fixed top edge, a pressure on the end of the foot and a point load at the corner.',
    build: () => {
      // L shape: vertical leg 40 wide x 100 tall, foot extends right: region [0,100]x[0,40] union [0,40]x[0,100]
      const cell = 10;
      const nodesMap = new Map<string, number>();
      const nodes: Model['nodes'] = [];
      const getN = (i: number, j: number) => { const k = `${i},${j}`; if (!nodesMap.has(k)) { nodesMap.set(k, nodes.length + 1); nodes.push({ x: i * cell, y: j * cell }); } return nodesMap.get(k)!; };
      const elements: Model['elements'] = [];
      for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) {
        const inL = i < 4 || j < 4;
        if (!inL) continue;
        const a = getN(i, j), b = getN(i + 1, j), c = getN(i + 1, j + 1), d = getN(i, j + 1);
        if ((i + j) % 2 === 0) elements.push({ nodes: [a, b, c], mat: 0 }, { nodes: [a, c, d], mat: 0 });
        else elements.push({ nodes: [a, b, d], mat: 0 }, { nodes: [b, c, d], mat: 0 });
      }
      const supports = [], edgeLoads: EdgeLoad[] = [];
      for (let i = 0; i <= 4; i++) supports.push({ node: getN(i, 10), ux: true, uy: true });
      for (let j = 0; j < 4; j++) edgeLoads.push({ n1: getN(10, j), n2: getN(10, j + 1), mode: 'normal', a1: -50, b1: 0, a2: -50, b2: 0 });
      return { ...plate({ name: 'E. L-bracket (plane strain)', analysis: 'planeStrain', units: 'N-mm' }), materials: [{ name: 'Steel', E: 200000, nu: 0.3 }], t: 1,
        nodes, elements, supports, edgeLoads, nodalLoads: [{ node: getN(4, 4), fx: 0, fy: -500 }] };
    } },
  { id: 'F', title: 'F. Dam: linearly varying (hydrostatic) pressure', blurb: 'Plane strain triangle cross-section with water pressure that grows linearly with depth, to show the linear edge-load formula.',
    build: () => {
      // gravity dam: triangle base 30, height 40 split into 3 strips of triangles; water on the left vertical face (x=0)
      const nodes = [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 0, y: 10 }, { x: 0, y: 20 }, { x: 0, y: 30 }, { x: 0, y: 40 }, { x: 22.5, y: 10 }, { x: 15, y: 20 }, { x: 7.5, y: 30 }];
      const elements: Model['elements'] = [
        { nodes: [1, 2, 7], mat: 0 }, { nodes: [1, 7, 3], mat: 0 },
        { nodes: [3, 7, 8], mat: 0 }, { nodes: [3, 8, 4], mat: 0 },
        { nodes: [4, 8, 9], mat: 0 }, { nodes: [4, 9, 5], mat: 0 }, { nodes: [5, 9, 6], mat: 0 },
      ];
      const w = 9.81; // unit weight of water, kN/m³: pressure = w × depth below the top (y = 40)
      const edgeLoads: EdgeLoad[] = [];
      for (const [a, b] of [[1, 3], [3, 4], [4, 5], [5, 6]]) {
        const ya = nodes[a - 1].y, yb = nodes[b - 1].y;
        edgeLoads.push({ n1: a, n2: b, mode: 'normal', a1: -w * (40 - ya), b1: 0, a2: -w * (40 - yb), b2: 0 });
      }
      return { ...plate({ name: 'F. Dam with hydrostatic load', analysis: 'planeStrain', units: 'kN-m' }), materials: [{ name: 'Concrete', E: 25e6, nu: 0.2 }],
        nodes, elements, supports: [{ node: 1, ux: true, uy: true }, { node: 2, ux: true, uy: true }], edgeLoads, nodalLoads: [], bodyForce: { xb: 0, yb: -24 } };
    } },
];
export const exampleById = (id: string) => EXAMPLES.find(e => e.id === id)!;
