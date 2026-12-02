import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../examples/examples';
import { analyze } from '../fem/analyze';
import { loganPlate } from '../test/fixtures';
import { generateRect } from '../model/generate';
import { STAGES } from './Stages';
import { Stage7 } from './stages3';
import { Inspector } from './Inspector';
import { MeshView } from './MeshView';
import { Editor } from './Editor';
import { Conventions, Help } from './Help';

const noop = () => {};
const view = (a: ReturnType<typeof analyze>) => renderToString(
  <MeshView a={a} opts={{ labels: true, dofs: true, loads: true, deformed: true, contour: 'vm', smooth: true, scaleMul: 1 }} setOpts={noop} selE={1} setSelE={noop} selNode={null} setSelNode={noop} mode="select" snap={0} onAddNode={noop} onAddElement={noop} />);

describe('UI smoke tests (server-rendered, no browser)', () => {
  for (const ex of EXAMPLES) {
    it(`example ${ex.id}: every stage, the inspector and the mesh view render`, () => {
      const a = analyze(ex.build());
      for (const [i, s] of STAGES.entries()) {
        const html = renderToString(<s.C a={a} selE={1} setSelE={noop} goto={noop} />);
        expect(html.length, `stage ${i + 1}`).toBeGreaterThan(50);
        expect(html).not.toContain('NaN');
        expect(html).not.toContain('undefined');
      }
      expect(renderToString(<Inspector a={a} e={1} />)).toMatch(/Element (<!-- -->)?1/);
      expect(view(a)).toContain('<svg');
    });
  }
  it('invalid and unstable models render explanations instead of crashing', () => {
    const bad = analyze(loganPlate({ elements: [{ nodes: [1, 2, 9], mat: 0 }] }));
    const unstable = analyze(loganPlate({ supports: [{ node: 1, ux: true, uy: true }] }));
    const empty = analyze({ ...loganPlate(), nodes: [], elements: [], supports: [], nodalLoads: [] });
    for (const a of [bad, unstable, empty]) {
      for (const s of STAGES) expect(() => renderToString(<s.C a={a} selE={1} setSelE={noop} goto={noop} />)).not.toThrow();
      expect(() => view(a)).not.toThrow();
      expect(() => renderToString(<Inspector a={a} e={1} />)).not.toThrow();
    }
    const html = renderToString(<Stage7 a={unstable} selE={1} setSelE={noop} goto={noop} />);
    expect(html).toContain('rotate rigidly about node 1');
  });
  it('editor tabs and help render', () => {
    const m = loganPlate();
    expect(renderToString(<Editor model={m} upd={noop} setModel={noop} issues={[]} mode="select" setMode={noop} snap={0} setSnap={noop} selE={1} setSelE={noop} />)).toContain('Plane stress');
    expect(renderToString(<Help />)).toContain('User guide');
    expect(renderToString(<Conventions />)).toContain('counterclockwise');
  });
  it('the solved Example A stage 7 shows the textbook displacement', () => {
    const a = analyze(EXAMPLES[0].build());
    const html = renderToString(<Stage7 a={a} selE={1} setSelE={noop} goto={noop} />);
    expect(html).toContain('609.6');
  });
  it('a 1,600-element model renders every stage quickly (big matrices are lazy / capped)', () => {
    const g = generateRect({ x0: 0, y0: 0, Lx: 40, Ly: 20, nx: 40, ny: 20, diagonal: '/' });
    const supports = g.nodes.map((p, i) => ({ p, i })).filter(({ p }) => p.x === 0).map(({ i }) => ({ node: i + 1, ux: true, uy: true }));
    const a = analyze(loganPlate({ nodes: g.nodes, elements: g.elements, supports, nodalLoads: [{ node: g.id(40, 20), fx: 1000, fy: 0 }] }));
    expect(a.solved).toBe(true);
    const t0 = performance.now();
    for (const s of STAGES) expect(renderToString(<s.C a={a} selE={5} setSelE={noop} goto={noop} />).length).toBeGreaterThan(50);
    renderToString(<Inspector a={a} e={5} />); view(a);
    expect(performance.now() - t0).toBeLessThan(8000);
  });
});
