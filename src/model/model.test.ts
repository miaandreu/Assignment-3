import { describe, expect, it } from 'vitest';
import { loganPlate } from '../test/fixtures';
import { hasErrors, validateModel } from './validate';
import { modelFromHash, modelToHash, modelToJSON, parseModel, parseTable } from './serialize';
import { emptyModel } from './types';

const codes = (m = loganPlate()) => validateModel(m).map(i => i.code);

describe('validation', () => {
  it('accepts Logan Example 6.2', () => { expect(validateModel(loganPlate())).toEqual([]); });
  it('empty model', () => { expect(codes(emptyModel())).toEqual(expect.arrayContaining(['no-nodes', 'no-elements'])); });
  it('duplicate nodes', () => { const m = loganPlate(); m.nodes.push({ ...m.nodes[0] }); expect(codes(m)).toContain('duplicate-node'); });
  it('missing node and repeated node', () => {
    const m = loganPlate(); m.elements.push({ nodes: [1, 2, 9], mat: 0 }, { nodes: [1, 1, 2], mat: 0 });
    expect(codes(m)).toEqual(expect.arrayContaining(['missing-node', 'repeated-node']));
  });
  it('degenerate (collinear) triangle gives a clear error', () => {
    const m = loganPlate(); m.nodes.push({ x: 10, y: 0 }); m.elements.push({ nodes: [1, 4, 5], mat: 0 });
    const i = validateModel(m).find(x => x.code === 'degenerate')!;
    expect(i.severity).toBe('error'); expect(i.message).toMatch(/collinear/);
  });
  it('sliver warning, unconnected node warning', () => {
    const m = loganPlate(); m.nodes.push({ x: 40, y: 0 }, { x: 60, y: 0.5 }); m.elements.push({ nodes: [4, 5, 6], mat: 0 });
    expect(codes(m)).toContain('sliver');
    const m2 = loganPlate(); m2.nodes.push({ x: 99, y: 99 });
    expect(codes(m2)).toContain('unconnected-node');
  });
  it('material checks', () => {
    const m = loganPlate(); m.materials[0] = { name: 'x', E: -1, nu: 0.7 };
    expect(codes(m)).toEqual(expect.arrayContaining(['bad-E', 'bad-nu']));
    const p = loganPlate({ analysis: 'planeStrain' }); p.materials[0].nu = 0.49;
    expect(codes(p)).toContain('nu-near-half');
    const u = loganPlate(); u.materials[0].E = 30; expect(codes(u)).toContain('implausible-E');
    expect(hasErrors(validateModel(loganPlate({ t: 0 })))).toBe(true);
  });
  it('edge load must sit on an element edge', () => {
    const m = loganPlate(); m.edgeLoads.push({ n1: 2, n2: 4, mode: 'global', a1: 1, b1: 0, a2: 1, b2: 0 });
    expect(codes(m)).toContain('edge-not-edge'); // 2-4 is not an edge (diagonal 1-3 is)
    const ok = loganPlate(); ok.edgeLoads.push({ n1: 3, n2: 4, mode: 'global', a1: 1, b1: 0, a2: 1, b2: 0 });
    expect(codes(ok)).toEqual([]);
    const inner = loganPlate(); inner.edgeLoads.push({ n1: 1, n2: 3, mode: 'global', a1: 1, b1: 0, a2: 1, b2: 0 });
    expect(codes(inner)).toContain('edge-interior');
  });
  it('detects overlapping elements but not touching ones', () => {
    const m = loganPlate(); m.elements.push({ nodes: [1, 4, 3], mat: 0 });
    expect(codes(m)).toContain('overlap');
    expect(codes(loganPlate())).not.toContain('overlap');
  });
  it('support problems', () => {
    const m = loganPlate(); m.supports.push({ node: 1, ux: true, uy: false }, { node: 9, ux: true, uy: true });
    expect(codes(m)).toEqual(expect.arrayContaining(['support-dup', 'support-node']));
  });
});

describe('serialization', () => {
  it('round-trips and is deterministic', () => {
    const m = loganPlate();
    const a = modelToJSON(m), b = modelToJSON(m);
    expect(a).toBe(b);
    const r = parseModel(a);
    expect(r.ok && modelToJSON(r.model)).toBe(a);
  });
  it('URL hash round-trips', () => {
    const h = modelToHash(loganPlate())!;
    const r = modelFromHash(h)!;
    expect(r.ok && modelToJSON(r.model)).toBe(modelToJSON(loganPlate()));
  });
  it('rejects garbage with a readable message', () => {
    expect(parseModel('{').ok).toBe(false);
    expect(parseModel('{"analysis":"x"}')).toMatchObject({ ok: false });
    expect(parseModel(JSON.stringify({ analysis: 'planeStress', materials: [{ E: 1, nu: 0.3 }], nodes: [[0]], elements: [] }))).toMatchObject({ ok: false });
  });
  it('parses pasted tables, skipping headers', () => {
    expect(parseTable('node\tx\ty\n1\t0\t0\n2, 0, 10\n')).toEqual([[1, 0, 0], [2, 0, 10]]);
  });
});
