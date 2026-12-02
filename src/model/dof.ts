/** DOF numbering: node n (1-based) owns global DOFs 2n-1 (u) and 2n (v); in code they are 0-based 2n-2 and 2n-1. */
export const dofU = (n: number) => 2 * (n - 1);
export const dofV = (n: number) => 2 * (n - 1) + 1;
export const dofName = (d: number) => `${d % 2 === 0 ? 'u' : 'v'}${Math.floor(d / 2) + 1}`;
export const dofTex = (d: number) => `${d % 2 === 0 ? 'u' : 'v'}_{${Math.floor(d / 2) + 1}}`;
export const forceTex = (d: number) => `F_{${Math.floor(d / 2) + 1}${d % 2 === 0 ? 'x' : 'y'}}`;
/** ID array of an element: global DOF indices (0-based) in the order u_i v_i u_j v_j u_m v_m. */
export const idArray = (nodes: readonly [number, number, number]): number[] => nodes.flatMap(n => [dofU(n), dofV(n)]);
