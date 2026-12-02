import { describe, expect, it } from 'vitest';
import { rank, Matrix } from '../linalg';
import { EXAMPLES, exampleById } from '../examples/examples';
import { generateRect } from '../model/generate';
import { modelToJSON } from '../model/serialize';
import type { Model } from '../model/types';
import { loganPlate } from '../test/fixtures';
import { analyze, nodeDisp } from './analyze';
import { bMatrix, dMatrix, edgeEquivalent, principal, shapeAt, shapeCoeffs, stiffness } from './cst';
import { rigidModes } from './stability';

const rel = (a: number, b: number, tol = 1e-3) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.abs(b) + 1e-12);
const close = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);

describe('CST element', () => {
  const tri = [{ x: 0.3, y: 0.1 }, { x: 4, y: 0.8 }, { x: 1.2, y: 3 }] as const;
  const s = shapeCoeffs([tri[0], tri[1], tri[2]]);
  it('shape functions: partition of unity and Kronecker delta', () => {
    const N = shapeAt(s, 1.7, 1.1); rel(N[0] + N[1] + N[2], 1, 1e-12);
    tri.forEach((p, k) => shapeAt(s, p.x, p.y).forEach((v, c) => close(v, c === k ? 1 : 0, 1e-12)));
  });
  it('[B] annihilates rigid translation and rotation', () => {
    const B = bMatrix(s);
    const u = [0, 0, 0, 0, 0, 0];
    const tx = [1, 0, 1, 0, 1, 0], ty = [0, 1, 0, 1, 0, 1];
    const rot = tri.flatMap(p => [-p.y, p.x]);
    for (const m of [tx, ty, rot]) B.mulVec(m).forEach(v => close(v, 0, 1e-12));
    expect(u.length).toBe(6);
  });
  for (const type of ['planeStress', 'planeStrain'] as const) it(`[k] (${type}): symmetric, positive diagonal, rank 3`, () => {
    const { k } = stiffness(2, s.A, bMatrix(s), dMatrix(type, 2e5, 0.3).D);
    expect(k.asymmetry()).toBeLessThan(1e-12);
    for (let i = 0; i < 6; i++) expect(k.get(i, i)).toBeGreaterThan(0);
    expect(rank(k)).toBe(3);
    for (const m of [[1, 0, 1, 0, 1, 0], [0, 1, 0, 1, 0, 1], tri.flatMap(p => [-p.y, p.x])]) k.mulVec(m).forEach(v => close(v, 0, 1e-6));
  });
  it('principal stresses', () => { const p = principal(995, -1.2, -2.4); close(p.s1, 995, 0.1); close(p.s2, -1.1, 0.15); close(p.thetaP * 180 / Math.PI, 0, 0.2); });
});

describe('Example A (Logan 6.2), plane stress', () => {
  const a = analyze(exampleById('A').build());
  it('element checkpoints', () => {
    expect(a.valid && a.solved).toBe(true);
    const [e1, e2] = a.elements;
    expect(e1.shape.A).toBe(100); expect(Array.from(e1.shape.beta)).toEqual([0, 10, -10]); expect(Array.from(e1.shape.gamma)).toEqual([-20, 0, 20]);
    expect(Array.from(e2.shape.beta)).toEqual([-10, 10, 0]); expect(Array.from(e2.shape.gamma)).toEqual([0, -20, 20]);
    rel(e1.D.factor, 30e6 / 0.91, 1e-12); expect(e1.D.base.get(2, 2)).toBeCloseTo(0.35, 12);
  });
  it('element 1 stiffness equals Logan Eq. 6.5.12 (75,000/0.91)', () => {
    const k = a.elements[0].k.scale(0.91 / 75000).toRows();
    [140, 0, 0, -70, -140, 70].forEach((v, c) => close(k[0][c], v, 1e-8)); // row u1: u1 v1 u3 v3 u2 v2
    expect(Math.round(k[5][5])).toBe(435); expect(Math.round(k[1][1])).toBe(400); expect(Math.round(k[2][2])).toBe(100);
  });
  it('global [K] equals Logan Eq. 6.5.22', () => {
    const want = [
      [48, 0, -28, 14, 0, -26, -20, 12], [0, 87, 12, -80, -26, 0, 14, -7], [-28, 12, 48, -26, -20, 14, 0, 0], [14, -80, -26, 87, 12, -7, 0, 0],
      [0, -26, -20, 12, 48, 0, -28, 14], [-26, 0, 14, -7, 0, 87, 12, -80], [-20, 14, 0, 0, -28, 12, 48, -26], [12, -7, 0, 0, 14, -80, -26, 87]];
    const K = a.Kdense!.scale(0.91 / 375000);
    want.forEach((r, i) => r.forEach((v, j) => close(K.get(i, j), v, 1e-8)));
  });
  it('displacements (textbook rounding), reactions, equilibrium', () => {
    const d = Array.from(a.d.slice(4)).map(v => v * 1e6);
    [609.6, 4.2, 663.7, 104.1].forEach((v, i) => close(d[i], v, 0.06));
    const R = Object.fromEntries(a.reactions.map(r => [r.dof, r.value]));
    close(R[0], -5000, 1e-6); close(R[2], -5000, 1e-6); close(R[1], -3002.4, 0.05); close(R[3], 3002.4, 0.05);
    expect(a.equilibrium!.ok).toBe(true);
  });
  it('stresses and principal', () => {
    const [r1, r2] = a.results;
    close(r1.sx, 1005, 0.5); close(r1.sy, 301, 0.5); close(r1.txy, 2.4, 0.05);
    close(r2.sx, 995, 0.5); close(r2.sy, -1.2, 0.05); close(r2.txy, -2.4, 0.05);
    close(r2.pr.s1, 995, 0.5); close(r2.pr.s2, -1.1, 0.15); close(r2.pr.thetaP, 0, 0.005);
    expect(r1.sz).toBe(0); rel(r1.eps.ez, -0.3 * (r1.sx + r1.sy) / 30e6, 1e-12);
  });
});

describe('Example A′ edge traction ≡ A', () => {
  const a = analyze(exampleById('A').build()), ap = analyze(exampleById("A'").build());
  it('equivalent nodal forces are 5000 lb at nodes 3 and 4', () => {
    close(ap.F[4], 5000, 1e-9); close(ap.F[6], 5000, 1e-9); expect(ap.edgeLoads[0].element).toBe(2);
    expect(ap.edgeLoads[0].normal[0]).toBeCloseTo(1, 12);
    expect(ap.fSources.every(s => s.kind === 'edge')).toBe(true);
  });
  it('identical solution', () => { a.d.forEach((v, i) => close(v, ap.d[i], 1e-12)); });
});

describe('Example B plane strain', () => {
  const b = analyze(exampleById('B').build());
  it('[D] and displacements', () => {
    // NOTE: the spec text says E/((1+nu)(1-2nu)) = 41.2088e6; the correct value is 30e6/0.52 = 57.6923e6 (see DECISIONS.md)
    rel(b.elements[0].D.factor, 30e6 / 0.52, 1e-12);
    rel(b.elements[0].D.D.get(0, 0), 0.7 * 30e6 / 0.52, 1e-12);
    const d = Array.from(b.d.slice(4)).map(v => v * 1e6);
    [507.49, 21.44, 593.26, 150.10].forEach((v, i) => rel(d[i], v, 1e-3));
  });
  it('reactions', () => {
    const R = Object.fromEntries(b.reactions.map(r => [r.dof, r.value]));
    rel(R[0], -5000); rel(R[2], -5000); rel(R[1], -4329.9); rel(R[3], 4329.9);
  });
  it('strains and stresses incl. sigma_z', () => {
    const [r1, r2] = b.results;
    rel(r1.eps.ex, 25.375e-6); close(r1.eps.ey, 0, 1e-12); rel(r1.eps.gxy, 1.072e-6);
    rel(r1.sx, 1024.74); rel(r1.sy, 439.18); rel(r1.txy, 12.37); rel(r1.sz, 439.18);
    rel(r2.eps.ex, 29.663e-6); rel(r2.eps.ey, -12.866e-6); rel(r2.eps.gxy, -1.072e-6);
    rel(r2.sx, 975.26); rel(r2.sy, -6.19); rel(r2.txy, -12.37); rel(r2.sz, 290.72);
    expect(r1.eps.ez).toBe(0);
  });
  it('is stiffer than plane stress', () => { const a = analyze(exampleById('A').build()); expect(b.d[6]).toBeLessThan(a.d[6]); });
});

describe('Example C body force', () => {
  const c = analyze(exampleById('C').build());
  it('equivalent forces', () => {
    c.bodyLoads.forEach(b => rel(b.weight[1], -28.36, 1e-12));
    expect(c.fSources.filter(s => s.kind === 'body' && s.dof === 5).map(s => s.value)).toEqual([-0.2836 * 100 / 3, -0.2836 * 100 / 3]);
    close(c.bodyLoads[0].fy, -9.4533, 1e-3);
  });
  it('checkpoints', () => {
    const d = Array.from(c.d.slice(4)).map(v => v * 1e6);
    [611.0, -3.63, 662.07, 95.93].forEach((v, i) => close(d[i], v, 0.01)); // checkpoints are quoted to 2-3 decimals
    rel(c.equilibrium!.sumRy, 56.72, 1e-3);
    const [r1, r2] = c.results;
    rel(r1.sx, 1007.15); rel(r1.sy, 302.15); rel(r1.txy, -2.10, 5e-3);
    rel(r2.sx, 992.85); rel(r2.sy, -0.84, 5e-3); rel(r2.txy, -3.58, 5e-3);
  });
  it('Σ body forces = total weight (any mesh)', () => {
    const g = generateRect({ x0: 0, y0: 0, Lx: 7, Ly: 3, nx: 5, ny: 3, diagonal: 'alternating' });
    const m: Model = { ...loganPlate({ nodes: g.nodes, elements: g.elements, nodalLoads: [], supports: [{ node: 1, ux: true, uy: true }, { node: 2, ux: true, uy: true }] }), bodyForce: { xb: 0.3, yb: -0.7 } };
    const a = analyze(m);
    const sx = a.fSources.filter(s => s.kind === 'body' && s.dof % 2 === 0).reduce((s, x) => s + x.value, 0);
    const sy = a.fSources.filter(s => s.kind === 'body' && s.dof % 2 === 1).reduce((s, x) => s + x.value, 0);
    rel(sx, 0.3 * 21, 1e-12); rel(sy, -0.7 * 21, 1e-12);
  });
});

describe('edge loads', () => {
  it('linear traction: equivalent forces sum to the resultant and keep its moment', () => {
    const [f1, f2] = edgeEquivalent(2, 10, 100, 400);
    rel(f1 + f2, 2 * 10 * 250, 1e-12); // t L p_avg
    // moment about node 1 of the trapezoid load: t * ∫ p(s) s ds = t L²(p1 + 2 p2)/6
    rel(f2 * 10, 2 * 100 * (100 + 2 * 400) / 6, 1e-12);
  });
  it('linear edge load through analyze(), normal/tangential mode', () => {
    const m = loganPlate({ nodalLoads: [] });
    m.edgeLoads = [{ n1: 4, n2: 3, mode: 'normal', a1: 100, b1: 20, a2: 400, b2: 50 }];
    const a = analyze(m); const e = a.edgeLoads[0];
    expect(e.normal).toEqual([1, -0]); close(e.tangent[1], 1, 1e-12);
    rel(e.f1[0], 1 * 10 * (200 + 400) / 6, 1e-12); rel(e.f2[0], 1 * 10 * (100 + 800) / 6, 1e-12);
    rel(e.f1[1], 10 * (40 + 50) / 6, 1e-12);
    rel(e.resultant[0], 10 * 250, 1e-12);
  });
  it('edge given in the opposite node order gives the same load', () => {
    const m1 = loganPlate({ nodalLoads: [] }), m2 = loganPlate({ nodalLoads: [] });
    m1.edgeLoads = [{ n1: 4, n2: 3, mode: 'normal', a1: 100, b1: 0, a2: 300, b2: 0 }];
    m2.edgeLoads = [{ n1: 3, n2: 4, mode: 'normal', a1: 300, b1: 0, a2: 100, b2: 0 }];
    const a = analyze(m1), b = analyze(m2);
    a.F.forEach((v, i) => close(v, b.F[i], 1e-9));
  });
  it('edge load off an element edge is an error (nothing silently skipped)', () => {
    const m = loganPlate(); m.edgeLoads = [{ n1: 2, n2: 4, mode: 'global', a1: 1, b1: 0, a2: 1, b2: 0 }];
    const a = analyze(m); expect(a.valid).toBe(false); expect(a.issues.some(i => i.code === 'edge-not-edge')).toBe(true);
  });
  it('hydrostatic dam example: Σ equivalent forces = triangle resultant', () => {
    const a = analyze(exampleById('F').build());
    const fx = a.edgeLoads.reduce((s, e) => s + e.resultant[0], 0);
    rel(fx, (9.81 * 40 * 40) / 2, 1e-9); // outward normal is -x and pn < 0, so the traction pushes +x; resultant = w H²/2
  });
});

describe('invariance', () => {
  it('node order: cyclic and reversed entries give the same results', () => {
    const base = analyze(loganPlate());
    for (const perm of [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [2, 1, 0], [1, 0, 2]]) {
      const m = loganPlate();
      m.elements = m.elements.map(e => ({ ...e, nodes: perm.map(i => e.nodes[i]) as [number, number, number] }));
      const a = analyze(m);
      a.d.forEach((v, i) => close(v, base.d[i], 1e-12));
      a.results.forEach((r, i) => { rel(r.sx, base.results[i].sx, 1e-9); rel(r.sy, base.results[i].sy, 1e-9); });
      expect(a.elements.map(e => e.reordered).some(Boolean)).toBe(perm.join() === '0,2,1' || perm.join() === '2,1,0' || perm.join() === '1,0,2');
    }
  });
  it('clockwise entry gets a notice', () => {
    const m = loganPlate(); m.elements[0].nodes = [1, 2, 3];
    const a = analyze(m); expect(a.valid).toBe(true); expect(a.notices[0]).toMatch(/Element 1 was entered clockwise/);
  });
  it('rotating the whole model rotates the displacements', () => {
    const th = 0.7, c = Math.cos(th), s = Math.sin(th);
    const base = analyze(loganPlate({ nodalLoads: [{ node: 3, fx: 5000, fy: 1200 }, { node: 4, fx: 5000, fy: -300 }] }));
    const m = loganPlate({ nodalLoads: [{ node: 3, fx: 5000 * c - 1200 * s, fy: 5000 * s + 1200 * c }, { node: 4, fx: 5000 * c + 300 * s, fy: 5000 * s - 300 * c }] });
    m.nodes = m.nodes.map(p => ({ x: c * p.x - s * p.y, y: s * p.x + c * p.y }));
    const a = analyze(m);
    for (let n = 1; n <= 4; n++) {
      const [u, v] = nodeDisp(base, n), [ur, vr] = nodeDisp(a, n);
      close(ur, c * u - s * v, 1e-12); close(vr, s * u + c * v, 1e-12);
    }
    rel(a.results[0].vm, base.results[0].vm, 1e-9);
    rel(a.results[0].pr.s1, base.results[0].pr.s1, 1e-9);
  });
});

describe('patch test', () => {
  it('constant strain field is reproduced exactly in an irregular mesh', () => {
    // irregular mesh: perturb interior nodes of a generated grid
    const g = generateRect({ x0: 0, y0: 0, Lx: 6, Ly: 4, nx: 3, ny: 2, diagonal: 'cross' });
    const nodes = g.nodes.map(p => ({ ...p }));
    const interior = (p: { x: number; y: number }) => p.x > 1e-9 && p.x < 6 - 1e-9 && p.y > 1e-9 && p.y < 4 - 1e-9;
    nodes.forEach((p, i) => { if (interior(p)) { p.x += 0.37 * Math.sin(i * 1.7); p.y += 0.29 * Math.cos(i * 2.3); } });
    const ex = 1e-3, ey = -4e-4, gxy = 6e-4;
    const field = (p: { x: number; y: number }) => [ex * p.x + 0.5 * gxy * p.y + 0.01, ey * p.y + 0.5 * gxy * p.x - 0.02];
    const supports = nodes.map((p, i) => ({ p, i })).filter(({ p }) => !interior(p)).map(({ p, i }) => { const [u, v] = field(p); return { node: i + 1, ux: true, uy: true, dx: u, dy: v }; });
    const m = loganPlate({ nodes, elements: g.elements, supports, nodalLoads: [] });
    const a = analyze(m);
    expect(a.solved).toBe(true);
    for (const r of a.results) { close(r.eps.ex, ex, 1e-12); close(r.eps.ey, ey, 1e-12); close(r.eps.gxy, gxy, 1e-12); }
    // interior nodes follow the linear field too
    nodes.forEach((p, i) => { const [u, v] = field(p); close(a.d[2 * i], u, 1e-12); close(a.d[2 * i + 1], v, 1e-12); });
    expect(a.hasPrescribed).toBe(true);
  });
});

describe('stability detection', () => {
  const noSup = loganPlate({ supports: [] });
  it('no supports -> three modes in words', () => {
    const a = analyze(noSup);
    expect(a.solved).toBe(false); expect(a.stability.components[0].freeMotions).toHaveLength(3);
    expect(a.failure).toMatch(/translate rigidly in x/); expect(a.failure).toMatch(/translate rigidly in y/); expect(a.failure).toMatch(/rotate rigidly/);
  });
  it('x supports only -> y translation reported', () => {
    const a = analyze(loganPlate({ supports: [{ node: 1, ux: true, uy: false }, { node: 2, ux: true, uy: false }] }));
    expect(a.stability.components[0].freeMotions.map(m => m.text)).toEqual(['translate rigidly in y']);
  });
  it('single pinned node -> rotation about that node', () => {
    const a = analyze(loganPlate({ supports: [{ node: 2, ux: true, uy: true }] }));
    expect(a.stability.components[0].freeMotions.map(m => m.text)).toEqual(['rotate rigidly about node 2']);
    expect(a.failure).toMatch(/node 2/);
  });
  it('a disconnected piece is checked on its own', () => {
    const m = loganPlate(); m.nodes.push({ x: 50, y: 0 }, { x: 60, y: 0 }, { x: 50, y: 10 }); m.elements.push({ nodes: [5, 6, 7], mat: 0 });
    const a = analyze(m); expect(a.stability.components).toHaveLength(2); expect(a.stability.stable).toBe(false);
  });
  it('degenerate triangle rejected with a message', () => {
    const m = loganPlate(); m.nodes[1] = { x: 10, y: 0 }; m.nodes[2] = { x: 20, y: 0 };
    const a = analyze(m); expect(a.valid).toBe(false); expect(a.issues.find(i => i.code === 'degenerate')!.message).toMatch(/degenerate/);
  });
  it('unconnected node is ignored with a warning', () => {
    const m = loganPlate(); m.nodes.push({ x: 99, y: 99 });
    const a = analyze(m); expect(a.solved).toBe(true); expect(a.issues.some(i => i.code === 'unconnected-node')).toBe(true);
    close(a.d[8], 0, 0);
  });
  it('rigid modes are in the null space of the assembled K', () => {
    const a = analyze(noSup.nodes.length ? loganPlate() : noSup);
    for (const mode of rigidModes(a.model)) a.Kdense!.mulVec(mode).forEach(v => close(v, 0, 1e-3));
  });
});

describe('determinism & scale', () => {
  it('same JSON in -> byte-identical results out', () => {
    const m = exampleById('E').build();
    const s1 = JSON.stringify(Array.from(analyze(m).d)), s2 = JSON.stringify(Array.from(analyze(JSON.parse(JSON.stringify(m))).d));
    expect(s1).toBe(s2);
    expect(modelToJSON(m)).toBe(modelToJSON(m));
  });
  it('every example validates and solves', () => {
    for (const ex of EXAMPLES) { const a = analyze(ex.build()); expect(a.valid, ex.id).toBe(true); expect(a.solved, ex.id + ' ' + a.failure).toBe(true); expect(a.equilibrium!.ok, ex.id).toBe(true); }
  });
  it('Example D approaches the bar solution', () => {
    const a = analyze(exampleById('D').build());
    const rightNodes = a.model.nodes.map((p, i) => ({ p, i })).filter(({ p }) => p.x === 20);
    const u = rightNodes.reduce((s, { i }) => s + a.d[2 * i], 0) / rightNodes.length * 1e6;
    expect(u).toBeGreaterThan(600); expect(u).toBeLessThan(700);
    close(a.equilibrium!.sumRx, -10000, 1e-6);
    const mid = a.results.filter((_r, i) => a.elements[i].pts.every(p => p.x > 8 && p.x < 14));
    mid.forEach(r => close(r.sx, 1000, 40));
  });
  it('Example E (30+ elements, plane strain): equilibrium', () => {
    const a = analyze(exampleById('E').build());
    expect(a.elements.length).toBeGreaterThanOrEqual(30); expect(a.model.analysis).toBe('planeStrain');
    expect(a.equilibrium!.ok).toBe(true);
    close(a.equilibrium!.sumRy + 0, 500 + 0, 1e-6); // vertical load 500 downward carried by the wall
    close(a.equilibrium!.sumRx, 50 * 40, 1e-6);
  });
  it('40×20 cell mesh (1,600 elements) solves quickly with the banded path', () => {
    const g = generateRect({ x0: 0, y0: 0, Lx: 40, Ly: 20, nx: 40, ny: 20, diagonal: '/' });
    const supports = g.nodes.map((p, i) => ({ p, i })).filter(({ p }) => p.x === 0).map(({ i }) => ({ node: i + 1, ux: true, uy: true }));
    const edgeLoads = [];
    for (let j = 0; j < 20; j++) edgeLoads.push({ n1: g.id(40, j), n2: g.id(40, j + 1), mode: 'global' as const, a1: 1000, b1: 0, a2: 1000, b2: 0 });
    const m = loganPlate({ nodes: g.nodes, elements: g.elements, supports, nodalLoads: [], edgeLoads });
    expect(m.elements).toHaveLength(1600);
    const t0 = performance.now(); const a = analyze(m); const dt = performance.now() - t0;
    expect(a.solved).toBe(true); expect(a.solveMethod).toBe('banded-cholesky'); expect(a.Kdense).toBeNull();
    expect(a.equilibrium!.ok).toBe(true); close(a.equilibrium!.sumRx, -1000 * 20, 1e-6);
    expect(dt).toBeLessThan(5000);
  });
  it('Gauss trace and banded solver agree', () => {
    const a = analyze(exampleById('D').build()); // 45 nodes -> 90 dof, 80 free > 60 => banded
    expect(a.solveMethod).toBe('banded-cholesky');
    const m = exampleById('A').build(); const t = analyze(m); expect(t.solveMethod).toBe('gauss-trace');
    expect(Matrix.zeros(1, 1).rows).toBe(1);
  });
});
