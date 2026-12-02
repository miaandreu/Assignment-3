import { useState } from 'react';
import { generateRect, type Diagonal } from '../model/generate';
import { deleteNode, renumberRCM } from '../model/edit';
import { halfBandwidth } from '../fem/quantities';
import { parseTable } from '../model/serialize';
import { UNIT_INFO, type Model, type UnitSystem } from '../model/types';
import type { Issue } from '../model/validate';
import type { EditMode } from './MeshView';

type Upd = (f: (m: Model) => Model) => void;

/** Number input that keeps what you type (e.g. "-" or "1e") and only commits valid numbers. */
export function NumInput({ value, onChange, bad, width = 70, step }: { value: number | undefined; onChange: (v: number) => void; bad?: boolean; width?: number; step?: string }) {
  const [txt, setTxt] = useState<string | null>(null);
  return <input type="text" inputMode="decimal" value={txt ?? (value === undefined ? '' : String(value))} className={bad ? 'bad' : ''} style={{ width }} data-step={step}
    onChange={e => { setTxt(e.target.value); const v = Number(e.target.value); if (e.target.value.trim() !== '' && Number.isFinite(v)) onChange(v); }}
    onBlur={() => setTxt(null)} aria-invalid={bad} />;
}

const PAGE = 100;
function Pager({ n, page, setPage }: { n: number; page: number; setPage: (p: number) => void }) {
  if (n <= PAGE) return null;
  const pages = Math.ceil(n / PAGE);
  return <div className="pager"><button onClick={() => setPage(Math.max(0, page - 1))} disabled={page === 0}>◀</button> rows {page * PAGE + 1}–{Math.min(n, (page + 1) * PAGE)} of {n} <button onClick={() => setPage(Math.min(pages - 1, page + 1))} disabled={page >= pages - 1}>▶</button></div>;
}

interface Props { model: Model; upd: Upd; setModel: (m: Model) => void; issues: Issue[]; mode: EditMode; setMode: (m: EditMode) => void; snap: number; setSnap: (s: number) => void; selE: number; setSelE: (e: number) => void }
const TABS = ['Setup', 'Nodes', 'Elements', 'Supports', 'Loads', 'Mesh tools'] as const;

export function Editor(p: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Setup');
  return (
    <div className="editor">
      <div className="tabs" role="tablist">{TABS.map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}{t === 'Nodes' && p.model.nodes.length ? ` (${p.model.nodes.length})` : ''}{t === 'Elements' && p.model.elements.length ? ` (${p.model.elements.length})` : ''}</button>)}</div>
      {tab === 'Setup' && <Setup {...p} />}
      {tab === 'Nodes' && <Nodes {...p} />}
      {tab === 'Elements' && <Elements {...p} />}
      {tab === 'Supports' && <Supports {...p} />}
      {tab === 'Loads' && <Loads {...p} />}
      {tab === 'Mesh tools' && <MeshTools {...p} />}
    </div>
  );
}

function Setup({ model: m, upd }: Props) {
  const u = UNIT_INFO[m.units];
  return (
    <div>
      <label className="row">Name <input value={m.name} onChange={e => upd(x => ({ ...x, name: e.target.value }))} style={{ width: '100%' }} /></label>
      <fieldset><legend>Formulation</legend>
        <label><input type="radio" checked={m.analysis === 'planeStress'} onChange={() => upd(x => ({ ...x, analysis: 'planeStress' }))} /> Plane stress (thin plate, σz = 0)</label><br />
        <label><input type="radio" checked={m.analysis === 'planeStrain'} onChange={() => upd(x => ({ ...x, analysis: 'planeStrain', t: x.t }))} /> Plane strain (long body, εz = 0)</label>
      </fieldset>
      <label className="row">Units <select value={m.units} onChange={e => upd(x => ({ ...x, units: e.target.value as UnitSystem }))}>
        {(Object.keys(UNIT_INFO) as UnitSystem[]).map(k => <option key={k} value={k}>{UNIT_INFO[k].label}</option>)}</select> <span className="muted">(label only, no conversion; stress in {u.stress})</span></label>
      <label className="row">Thickness t <NumInput value={m.t} onChange={t => upd(x => ({ ...x, t }))} bad={!(m.t > 0)} /> {u.length}</label>
      {m.analysis === 'planeStrain' && <p className="hint">Plane strain describes a unit-thickness slice of a long body, so t = 1 is the normal choice.</p>}
      <h4>Materials</h4>
      <table className="grid compact"><thead><tr><th>#</th><th>name</th><th>E ({u.stress})</th><th>ν</th><th /></tr></thead>
        <tbody>{m.materials.map((x, i) => <tr key={i}><td>{i + 1}</td>
          <td><input value={x.name} style={{ width: 80 }} onChange={e => upd(mm => ({ ...mm, materials: mm.materials.map((y, k) => k === i ? { ...y, name: e.target.value } : y) }))} /></td>
          <td><NumInput value={x.E} width={90} bad={!(x.E > 0)} onChange={E => upd(mm => ({ ...mm, materials: mm.materials.map((y, k) => k === i ? { ...y, E } : y) }))} /></td>
          <td><NumInput value={x.nu} width={50} bad={!(x.nu > -1 && x.nu < 0.5)} onChange={nu => upd(mm => ({ ...mm, materials: mm.materials.map((y, k) => k === i ? { ...y, nu } : y) }))} /></td>
          <td><button className="icon danger" disabled={m.materials.length < 2} title="delete" onClick={() => upd(mm => ({ ...mm, materials: mm.materials.filter((_, k) => k !== i), elements: mm.elements.map(e => ({ ...e, mat: e.mat === i ? 0 : e.mat > i ? e.mat - 1 : e.mat })) }))}>✕</button></td></tr>)}</tbody></table>
      <button className="add" onClick={() => upd(x => ({ ...x, materials: [...x.materials, { name: `Material ${x.materials.length + 1}`, E: x.materials[0]?.E ?? 1e7, nu: x.materials[0]?.nu ?? 0.3 }] }))}>+ material</button>
    </div>
  );
}

function Nodes({ model: m, upd, mode, setMode, snap, setSnap }: Props) {
  const [page, setPage] = useState(0);
  const rows = m.nodes.map((n, i) => ({ n, i })).slice(page * PAGE, (page + 1) * PAGE);
  return (
    <div>
      <div className="row"><button className={mode === 'addNode' ? 'active' : ''} onClick={() => setMode(mode === 'addNode' ? 'select' : 'addNode')}>{mode === 'addNode' ? 'Stop adding' : 'Click to add nodes'}</button>
        <label> snap to grid <NumInput value={snap} onChange={setSnap} width={50} /></label> <span className="muted">(0 = off)</span></div>
      <table className="grid compact"><thead><tr><th>node</th><th>x</th><th>y</th><th /></tr></thead>
        <tbody>{rows.map(({ n, i }) => <tr key={i}><td>{i + 1}</td>
          <td><NumInput value={n.x} onChange={x => upd(mm => ({ ...mm, nodes: mm.nodes.map((q, k) => k === i ? { ...q, x } : q) }))} /></td>
          <td><NumInput value={n.y} onChange={y => upd(mm => ({ ...mm, nodes: mm.nodes.map((q, k) => k === i ? { ...q, y } : q) }))} /></td>
          <td><button className="icon danger" title="delete node (and its elements and loads)" onClick={() => upd(mm => deleteNode(mm, i + 1))}>✕</button></td></tr>)}</tbody></table>
      <Pager n={m.nodes.length} page={page} setPage={setPage} />
      <button className="add" onClick={() => upd(mm => ({ ...mm, nodes: [...mm.nodes, { x: 0, y: 0 }] }))}>+ node</button>
      <PasteBox kind="nodes" upd={upd} />
    </div>
  );
}

function Elements({ model: m, upd, mode, setMode, selE, setSelE }: Props) {
  const [page, setPage] = useState(0);
  const rows = m.elements.map((e, i) => ({ e, i })).slice(page * PAGE, (page + 1) * PAGE);
  const N = m.nodes.length;
  const setNode = (i: number, k: number, v: number) => upd(mm => ({ ...mm, elements: mm.elements.map((e, q) => q === i ? { ...e, nodes: e.nodes.map((x, c) => c === k ? Math.round(v) : x) as [number, number, number] } : e) }));
  return (
    <div>
      <div className="row"><button className={mode === 'addElement' ? 'active' : ''} onClick={() => setMode(mode === 'addElement' ? 'select' : 'addElement')}>{mode === 'addElement' ? 'Stop adding' : 'Click 3 nodes to add a triangle'}</button></div>
      <p className="hint">Nodes i, j, m should run counterclockwise; clockwise entries are reordered automatically (with a notice).</p>
      <table className="grid compact"><thead><tr><th>elem</th><th>i</th><th>j</th><th>m</th><th>mat</th><th>t</th><th /></tr></thead>
        <tbody>{rows.map(({ e, i }) => <tr key={i} className={selE === i + 1 ? 'sel' : ''} onClick={() => setSelE(i + 1)}><td>{i + 1}</td>
          {[0, 1, 2].map(k => <td key={k}><NumInput width={44} value={e.nodes[k]} bad={!(e.nodes[k] >= 1 && e.nodes[k] <= N)} onChange={v => setNode(i, k, v)} /></td>)}
          <td><select value={e.mat} onChange={ev => upd(mm => ({ ...mm, elements: mm.elements.map((q, c) => c === i ? { ...q, mat: +ev.target.value } : q) }))}>{m.materials.map((_, k) => <option key={k} value={k}>{k + 1}</option>)}</select></td>
          <td><NumInput width={44} value={e.t ?? m.t} onChange={t => upd(mm => ({ ...mm, elements: mm.elements.map((q, c) => c === i ? { ...q, t } : q) }))} /></td>
          <td><button className="icon danger" title="delete element" onClick={() => upd(mm => ({ ...mm, elements: mm.elements.filter((_, c) => c !== i), edgeLoads: mm.edgeLoads }))}>✕</button></td></tr>)}</tbody></table>
      <Pager n={m.elements.length} page={page} setPage={setPage} />
      <button className="add" onClick={() => upd(mm => ({ ...mm, elements: [...mm.elements, { nodes: [1, 2, 3], mat: 0 }] }))} disabled={N < 3}>+ element</button>
      <PasteBox kind="elements" upd={upd} />
    </div>
  );
}

function PasteBox({ kind, upd }: { kind: 'nodes' | 'elements'; upd: Upd }) {
  const [txt, setTxt] = useState('');
  const [msg, setMsg] = useState('');
  const go = (replace: boolean) => {
    const rows = parseTable(txt);
    if (!rows.length) { setMsg('No numeric rows found. Paste lines like “0 0” (x y) or “1 0 10” (node x y) for nodes, “1 3 2” or “1 1 3 2” for elements.'); return; }
    if (kind === 'nodes') {
      const nodes = rows.map(r => ({ x: r[r.length - 2], y: r[r.length - 1] }));
      if (rows.some(r => r.length < 2)) { setMsg('Each node row needs at least x and y.'); return; }
      upd(m => ({ ...m, nodes: replace ? nodes : [...m.nodes, ...nodes] }));
    } else {
      if (rows.some(r => r.length < 3)) { setMsg('Each element row needs three node numbers (optionally preceded by the element number).'); return; }
      const els = rows.map(r => ({ nodes: r.slice(-3).map(Math.round) as [number, number, number], mat: 0 }));
      upd(m => ({ ...m, elements: replace ? els : [...m.elements, ...els] }));
    }
    setMsg(`Imported ${rows.length} ${kind}.`); setTxt('');
  };
  return (
    <details className="paste"><summary>Paste {kind} from Excel / CSV</summary>
      <textarea rows={4} value={txt} onChange={e => setTxt(e.target.value)} placeholder={kind === 'nodes' ? 'x, y   (or: n, x, y)\n0, 0\n0, 10\n20, 10' : 'i, j, m   (or: e, i, j, m)\n1, 3, 2\n1, 4, 3'} style={{ width: '100%' }} />
      <button onClick={() => go(false)}>Append</button> <button onClick={() => go(true)}>Replace all</button> {msg && <span className="muted">{msg}</span>}
    </details>
  );
}

function Supports({ model: m, upd }: Props) {
  const [axis, setAxis] = useState<'x' | 'y'>('x'); const [val, setVal] = useState(0);
  const [fx, setFx] = useState(true), [fy, setFy] = useState(true);
  const [page, setPage] = useState(0);
  const N = m.nodes.length;
  const setS = (i: number, patch: Partial<Model['supports'][number]>) => upd(mm => ({ ...mm, supports: mm.supports.map((s, k) => k === i ? { ...s, ...patch } : s) }));
  return (
    <div>
      <table className="grid compact"><thead><tr><th>node</th><th>u fixed</th><th>v fixed</th><th>prescribed u</th><th>prescribed v</th><th /></tr></thead>
        <tbody>{m.supports.slice(page * PAGE, (page + 1) * PAGE).map((s, i0) => { const i = page * PAGE + i0; return <tr key={i}>
          <td><NumInput width={44} value={s.node} bad={!(s.node >= 1 && s.node <= N)} onChange={v => setS(i, { node: Math.round(v) })} /></td>
          <td><input type="checkbox" checked={s.ux} onChange={e => setS(i, { ux: e.target.checked })} /></td>
          <td><input type="checkbox" checked={s.uy} onChange={e => setS(i, { uy: e.target.checked })} /></td>
          <td><NumInput width={60} value={s.dx ?? 0} onChange={v => setS(i, { dx: v })} /></td>
          <td><NumInput width={60} value={s.dy ?? 0} onChange={v => setS(i, { dy: v })} /></td>
          <td><button className="icon danger" onClick={() => upd(mm => ({ ...mm, supports: mm.supports.filter((_, k) => k !== i) }))}>✕</button></td></tr>; })}</tbody></table>
      <Pager n={m.supports.length} page={page} setPage={setPage} />
      <div className="row"><button className="add" onClick={() => upd(mm => ({ ...mm, supports: [...mm.supports, { node: 1, ux: true, uy: true }] }))} disabled={N === 0}>+ support</button>
        <button onClick={() => upd(mm => ({ ...mm, supports: [] }))} disabled={!m.supports.length}>clear all</button></div>
      <details className="paste" open><summary>Quick add: supports on all nodes along a line</summary>
        <div className="row">nodes with <select value={axis} onChange={e => setAxis(e.target.value as 'x' | 'y')}><option>x</option><option>y</option></select> = <NumInput value={val} onChange={setVal} width={60} />
          <label><input type="checkbox" checked={fx} onChange={e => setFx(e.target.checked)} />u</label><label><input type="checkbox" checked={fy} onChange={e => setFy(e.target.checked)} />v</label>
          <button onClick={() => upd(mm => {
            const tol = 1e-9 * Math.max(1, Math.abs(val), ...mm.nodes.map(n => Math.abs(n.x) + Math.abs(n.y)));
            const hit = mm.nodes.map((n, i) => ({ n, i: i + 1 })).filter(({ n }) => Math.abs(n[axis] - val) <= tol).map(x => x.i);
            return { ...mm, supports: [...mm.supports.filter(s => !hit.includes(s.node)), ...hit.map(node => ({ node, ux: fx, uy: fy }))] };
          })}>apply</button></div>
        <p className="hint">Fixed = both ticked. Roller-x = only u ticked (free to move in y). Tick a box and give a value for a prescribed (nonzero) displacement.</p></details>
    </div>
  );
}

function Loads({ model: m, upd }: Props) {
  const [elSel, setElSel] = useState(1), [edge, setEdge] = useState(0);
  const N = m.nodes.length, u = UNIT_INFO[m.units];
  const addEdge = () => {
    const el = m.elements[elSel - 1]; if (!el) return;
    const [a, b, c] = el.nodes; const pairs: [number, number][] = [[a, b], [b, c], [c, a]];
    const [n1, n2] = pairs[edge];
    upd(mm => ({ ...mm, edgeLoads: [...mm.edgeLoads, { n1, n2, mode: 'global', a1: 0, b1: 0, a2: 0, b2: 0 }] }));
  };
  const setE = (i: number, patch: Partial<Model['edgeLoads'][number]>) => upd(mm => ({ ...mm, edgeLoads: mm.edgeLoads.map((l, k) => k === i ? { ...l, ...patch } : l) }));
  return (
    <div>
      <h4>Nodal forces ({u.force})</h4>
      <table className="grid compact"><thead><tr><th>node</th><th>Fx</th><th>Fy</th><th /></tr></thead>
        <tbody>{m.nodalLoads.map((l, i) => <tr key={i}>
          <td><NumInput width={44} value={l.node} bad={!(l.node >= 1 && l.node <= N)} onChange={v => upd(mm => ({ ...mm, nodalLoads: mm.nodalLoads.map((q, k) => k === i ? { ...q, node: Math.round(v) } : q) }))} /></td>
          <td><NumInput width={70} value={l.fx} onChange={v => upd(mm => ({ ...mm, nodalLoads: mm.nodalLoads.map((q, k) => k === i ? { ...q, fx: v } : q) }))} /></td>
          <td><NumInput width={70} value={l.fy} onChange={v => upd(mm => ({ ...mm, nodalLoads: mm.nodalLoads.map((q, k) => k === i ? { ...q, fy: v } : q) }))} /></td>
          <td><button className="icon danger" onClick={() => upd(mm => ({ ...mm, nodalLoads: mm.nodalLoads.filter((_, k) => k !== i) }))}>✕</button></td></tr>)}</tbody></table>
      <button className="add" onClick={() => upd(mm => ({ ...mm, nodalLoads: [...mm.nodalLoads, { node: 1, fx: 0, fy: 0 }] }))} disabled={N === 0}>+ nodal force</button>

      <h4>Edge (surface traction) loads, force per area ({u.stress})</h4>
      <p className="hint">Pick an element and one of its edges. “Global” gives (px, py). “Normal/tangent” gives pn (+ = outward, so pressure is negative) and pt (along the edge, counterclockwise from the outward normal). Enter p at both ends; equal values = uniform.</p>
      <div className="row">element <NumInput value={elSel} onChange={v => setElSel(Math.max(1, Math.round(v)))} width={44} /> edge <select value={edge} onChange={e => setEdge(+e.target.value)}><option value={0}>i–j</option><option value={1}>j–m</option><option value={2}>m–i</option></select> <button onClick={addEdge} disabled={!m.elements[elSel - 1]}>add edge load</button></div>
      {m.edgeLoads.map((l, i) => (
        <div key={i} className="edgecard">
          <div className="row">edge nodes <NumInput width={40} value={l.n1} onChange={v => setE(i, { n1: Math.round(v) })} bad={!(l.n1 >= 1 && l.n1 <= N)} />→<NumInput width={40} value={l.n2} onChange={v => setE(i, { n2: Math.round(v) })} bad={!(l.n2 >= 1 && l.n2 <= N)} />
            <select value={l.mode} onChange={e => setE(i, { mode: e.target.value as 'global' | 'normal' })}><option value="global">global px, py</option><option value="normal">normal pn, tangent pt</option></select>
            <button className="icon danger" onClick={() => upd(mm => ({ ...mm, edgeLoads: mm.edgeLoads.filter((_, k) => k !== i) }))}>✕</button></div>
          <table className="grid compact"><thead><tr><th /><th>{l.mode === 'global' ? 'px' : 'pn'}</th><th>{l.mode === 'global' ? 'py' : 'pt'}</th></tr></thead><tbody>
            <tr><td>at node {l.n1}</td><td><NumInput width={70} value={l.a1} onChange={v => setE(i, { a1: v })} /></td><td><NumInput width={70} value={l.b1} onChange={v => setE(i, { b1: v })} /></td></tr>
            <tr><td>at node {l.n2}</td><td><NumInput width={70} value={l.a2} onChange={v => setE(i, { a2: v })} /></td><td><NumInput width={70} value={l.b2} onChange={v => setE(i, { b2: v })} /></td></tr></tbody></table>
        </div>
      ))}
      <div className="row"><button onClick={() => upd(mm => ({ ...mm, edgeLoads: mm.edgeLoads.map(l => ({ ...l, a2: l.a1, b2: l.b1 })) }))} disabled={!m.edgeLoads.length}>make all uniform</button></div>

      <h4>Body force ({u.body})</h4>
      <div className="row">Xb <NumInput value={m.bodyForce.xb} onChange={xb => upd(mm => ({ ...mm, bodyForce: { ...mm.bodyForce, xb } }))} /> Yb <NumInput value={m.bodyForce.yb} onChange={yb => upd(mm => ({ ...mm, bodyForce: { ...mm.bodyForce, yb } }))} /></div>
      <p className="hint">Per unit volume, e.g. self-weight ρg in −y: Yb = −0.2836 for steel in lb/in³.</p>
    </div>
  );
}

function MeshTools({ model: m, upd, setModel }: Props) {
  const [g, setG] = useState({ x0: 0, y0: 0, Lx: 20, Ly: 10, nx: 4, ny: 2, diagonal: '/' as Diagonal });
  const [append, setAppend] = useState(false);
  const [bw, setBw] = useState<string>('');
  const num = (k: 'x0' | 'y0' | 'Lx' | 'Ly' | 'nx' | 'ny') => <NumInput width={56} value={g[k]} onChange={v => setG({ ...g, [k]: k === 'nx' || k === 'ny' ? Math.max(1, Math.min(300, Math.round(v))) : v })} />;
  const gen = () => {
    const r = generateRect(g);
    const sz = (g.nx + 1) * (g.ny + 1);
    if (sz > 20000 && !confirm(`This makes ${sz} nodes; the page may be slow. Continue?`)) return;
    if (append) upd(mm => { const off = mm.nodes.length; return { ...mm, nodes: [...mm.nodes, ...r.nodes], elements: [...mm.elements, ...r.elements.map(e => ({ ...e, nodes: e.nodes.map(n => n + off) as [number, number, number] }))] }; });
    else upd(mm => ({ ...mm, nodes: r.nodes, elements: r.elements, supports: [], nodalLoads: [], edgeLoads: [] }));
  };
  return (
    <div>
      <h4>Rectangle mesh generator</h4>
      <p className="hint">A helper, not a limit: it just fills the tables, which you can then edit freely.</p>
      <div className="row">origin x {num('x0')} y {num('y0')}</div>
      <div className="row">size Lx {num('Lx')} Ly {num('Ly')}</div>
      <div className="row">cells nx {num('nx')} ny {num('ny')}</div>
      <div className="row">diagonals <select value={g.diagonal} onChange={e => setG({ ...g, diagonal: e.target.value as Diagonal })}><option value="/">/ all</option><option value="\">\ all</option><option value="alternating">alternating</option><option value="cross">crossed (centre node)</option></select></div>
      <div className="row"><label><input type="checkbox" checked={append} onChange={e => setAppend(e.target.checked)} /> append to current mesh (otherwise replaces nodes, elements, supports and loads)</label></div>
      <button className="primary" onClick={gen}>Generate ({g.diagonal === 'cross' ? 4 * g.nx * g.ny : 2 * g.nx * g.ny} elements)</button>
      <h4>Renumber nodes</h4>
      <p className="hint">Renumbering with reverse Cuthill–McKee shrinks the bandwidth of [K] (cheaper solves). Everything that refers to node numbers is updated.</p>
      <button onClick={() => { const before = halfBandwidth(m.elements.map(e => e.nodes)); const nm = renumberRCM(m); const after = halfBandwidth(nm.elements.map(e => e.nodes)); setBw(`Half-bandwidth (in DOFs) ${before} → ${after}.`); setModel(nm); }} disabled={!m.elements.length}>Renumber (RCM)</button>
      {' '}<span className="muted">{bw || (m.elements.length ? `Current half-bandwidth: ${halfBandwidth(m.elements.map(e => e.nodes))} DOFs.` : '')}</span>
    </div>
  );
}
