/**
 * Data model. Everything the user can enter lives here, and it is plain JSON so it can be exported,
 * imported, shared by URL and fed to the tests unchanged.
 * Nodes are numbered 1..N by their position in `nodes` (node n owns DOFs 2n-1 and 2n).
 */
export type AnalysisType = 'planeStress' | 'planeStrain';
export type UnitSystem = 'lb-in' | 'kip-in' | 'N-mm' | 'kN-m';

export interface NodeDef { x: number; y: number }
export interface Material { name: string; E: number; nu: number }
export interface ElementDef {
  /** Node numbers (1-based) i, j, m. Logan's convention wants counterclockwise; clockwise input is fixed automatically. */
  nodes: [number, number, number];
  /** Index into `materials` (0-based). */
  mat: number;
  /** Optional per-element thickness; model thickness is used when omitted. */
  t?: number;
}
export interface SupportDef {
  node: number;
  ux: boolean;
  uy: boolean;
  /** Prescribed (nonzero) displacement values; 0 when omitted. Only meaningful when the matching flag is true. */
  dx?: number;
  dy?: number;
}
export interface NodalLoad { node: number; fx: number; fy: number }
/** Traction on the edge from node n1 to node n2 (must be an element edge). Values are force per unit area (stress units). */
export interface EdgeLoad {
  n1: number;
  n2: number;
  /** 'global': components (px, py). 'normal': (pn, pt) with pn positive = outward (tension), pt along the edge's outward normal rotated +90 degrees. */
  mode: 'global' | 'normal';
  /** Traction at n1 and at n2. Equal values = uniform. */
  a1: number; b1: number;
  a2: number; b2: number;
}
export interface BodyForce { xb: number; yb: number }

export interface Model {
  name: string;
  analysis: AnalysisType;
  units: UnitSystem;
  /** Default thickness. In plane strain this is the unit-thickness slice (default 1). */
  t: number;
  materials: Material[];
  nodes: NodeDef[];
  elements: ElementDef[];
  supports: SupportDef[];
  nodalLoads: NodalLoad[];
  edgeLoads: EdgeLoad[];
  bodyForce: BodyForce;
}

export const UNIT_INFO: Record<UnitSystem, { label: string; force: string; length: string; stress: string; body: string; eRange: [number, number] }> = {
  'lb-in': { label: 'lb–in', force: 'lb', length: 'in', stress: 'psi', body: 'lb/in³', eRange: [1e4, 1e9] },
  'kip-in': { label: 'kip–in', force: 'kip', length: 'in', stress: 'ksi', body: 'kip/in³', eRange: [10, 1e6] },
  'N-mm': { label: 'N–mm', force: 'N', length: 'mm', stress: 'MPa', body: 'N/mm³', eRange: [1, 1e6] },
  'kN-m': { label: 'kN–m', force: 'kN', length: 'm', stress: 'kPa', body: 'kN/m³', eRange: [1e2, 1e9] },
};

export function emptyModel(): Model {
  return {
    name: 'New model', analysis: 'planeStress', units: 'lb-in', t: 1,
    materials: [{ name: 'Material 1', E: 30e6, nu: 0.3 }],
    nodes: [], elements: [], supports: [], nodalLoads: [], edgeLoads: [], bodyForce: { xb: 0, yb: 0 },
  };
}
