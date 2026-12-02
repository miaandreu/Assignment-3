import type { ComponentType } from 'react';
import type { StageProps } from './common';
import { Stage1, Stage2, Stage3 } from './stages1';
import { Stage4, Stage5, Stage6 } from './stages2';
import { Stage7, Stage8, Stage9, Stage10, Stage11 } from './stages3';

export const STAGES: { title: string; short: string; C: ComponentType<StageProps> }[] = [
  { title: 'Model definition and mesh', short: 'Model', C: Stage1 },
  { title: 'DOF numbering and ID arrays', short: 'DOFs', C: Stage2 },
  { title: 'Element formulation', short: 'Element', C: Stage3 },
  { title: 'Global stiffness assembly', short: 'Assembly', C: Stage4 },
  { title: 'Loads → equivalent nodal forces → {F}', short: 'Loads', C: Stage5 },
  { title: 'Boundary conditions and reduced equations', short: 'Supports', C: Stage6 },
  { title: 'Solve for displacements', short: 'Solve', C: Stage7 },
  { title: 'Reactions and equilibrium check', short: 'Reactions', C: Stage8 },
  { title: 'Element strains', short: 'Strains', C: Stage9 },
  { title: 'Element stresses, principal and von Mises', short: 'Stresses', C: Stage10 },
  { title: 'Deformed shape and contour plots', short: 'Plots', C: Stage11 },
];
