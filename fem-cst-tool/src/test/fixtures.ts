import type { Model } from '../model/types';
import { emptyModel } from '../model/types';

/** Logan Example 6.2 (plane stress), nodal loads as in the textbook. */
export function loganPlate(over: Partial<Model> = {}): Model {
  return {
    ...emptyModel(),
    name: 'Logan Example 6.2', analysis: 'planeStress', units: 'lb-in', t: 1,
    materials: [{ name: 'Steel-ish', E: 30e6, nu: 0.3 }],
    nodes: [{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 20, y: 10 }, { x: 20, y: 0 }],
    elements: [{ nodes: [1, 3, 2], mat: 0 }, { nodes: [1, 4, 3], mat: 0 }],
    supports: [{ node: 1, ux: true, uy: true }, { node: 2, ux: true, uy: true }],
    nodalLoads: [{ node: 3, fx: 5000, fy: 0 }, { node: 4, fx: 5000, fy: 0 }],
    ...over,
  };
}
