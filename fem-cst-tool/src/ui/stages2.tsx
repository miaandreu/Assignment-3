import { useEffect, useMemo, useRef, useState } from 'react';
import { Matrix } from '../linalg';
import { DENSE_K_MAX, INVERSE_MAX, type Analysis } from '../fem/analyze';
import { UNIT_INFO } from '../model/types';
import { forceTex, dofTex } from '../model/dof';
import { Eq, NotSolved, Say, Sub, Why, type StageProps, dofWord } from './common';
import { dofLabel, dofLabels, forceLabel, MatrixView, useDisplay, useNum, VectorView } from './Tex';
import { fmtNum } from './format';

const HL = '#fde68a';

/** Sparse pattern of [K] drawn on a canvas, with the footprint of one element highlighted. */
export function SparsityView({ a, e }: { a: Analysis; e?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const n = a.ndof;
  const px = Math.max(1, Math.min(4, Math.floor(480 / n)));
  const size = Math.min(520, n * px);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext('2d')!; ctx.clearRect(0, 0, c.width, c.height);
    const s = size / n;
    ctx.fillStyle = '#3b82f6';
    for (let i = 0; i < n; i++) for (let j = Math.max(0, i - a.halfBand); j <= Math.min(n - 1, i + a.halfBand); j++) if (a.K.get(i, j) !== 0) ctx.fillRect(j * s, i * s, Math.max(1, s), Math.max(1, s));
    if (e) { const el = a.elements[e - 1]; ctx.fillStyle = '#f59e0b'; for (const i of el.ids) for (const j of el.ids) ctx.fillRect(j * s - 1, i * s - 1, Math.max(3, s + 2), Math.max(3, s + 2)); }
  }, [a, e, n, size]);
  return <div><canvas ref={ref} width={size} height={size} className="sparse" aria-label="sparsity pattern of the global stiffness matrix" />
    <div className="muted">Blue = nonzero entries of [K] ({n}×{n}); half-bandwidth {a.halfBand}. {e ? <>Orange = entries touched by element {e}.</> : null}</div></div>;
}

/* ---------------- Stage 4: assembly ---------------- */
export function Stage4({ a, selE, setSelE }: StageProps) {
  const d = useDisplay();
  const nE = a.elements.length;
  const e = Math.min(Math.max(1, selE), nE);
  const dense = a.Kdense !== null;
  const nd = a.ndof;
  const labels = useMemo(() => dofLabels(Array.from({ length: nd }, (_, i) => i)), [nd]);
  const nodeOf = useMemo(() => Array.from({ length: nd }, (_, i) => Math.floor(i / 2) + 1), [nd]);
  const el = a.elements[e - 1];
  const expanded = useMemo(() => {
    if (!dense || !el) return null;
    const M = new Matrix(nd, nd);
    for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) M.add(el.ids[r], el.ids[c], el.k.get(r, c));
    return M;
  }, [a, e, dense, nd]); // eslint-disable-line react-hooks/exhaustive-deps
  const running = useMemo(() => {
    if (!dense) return null;
    const M = new Matrix(nd, nd);
    for (let k = 0; k < e; k++) for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) M.add(a.elements[k].ids[r], a.elements[k].ids[c], a.elements[k].k.get(r, c));
    return M;
  }, [a, e, dense, nd]);
  const touched = useMemo(() => { const s = new Set<number>(); el?.ids.forEach(i => el.ids.forEach(j => s.add(i * nd + j))); return s; }, [el, nd]);
  const fill = useMemo(() => (i: number, j: number) => (touched.has(i * nd + j) ? HL : undefined), [touched, nd]);
  // a cell where two elements add up (worked example)
  const worked = useMemo(() => {
    const seen = new Map<number, { e: number; r: number; c: number }[]>();
    for (const x of a.elements.slice(0, 300)) for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) {
      const key = x.ids[r] * nd + x.ids[c];
      (seen.get(key) ?? seen.set(key, []).get(key)!).push({ e: x.e, r, c });
    }
    for (const [key, v] of seen) if (v.length >= 2 && v.every(t => a.elements[t.e - 1].k.get(t.r, t.c) !== 0)) return { row: Math.floor(key / nd), col: key % nd, parts: v };
    return null;
  }, [a, nd]);
  if (!a.valid) return <NotSolved a={a} />;
  const u = UNIT_INFO[a.model.units];
  return (
    <div>
      <Why>Neighbouring triangles share nodes, so a node’s DOF receives stiffness from every element touching it. Assembly (the direct stiffness method) just adds each element’s [k] into the global [K] at the rows and columns given by its ID array. The result is the matrix of the whole structure: {'{F}'} = [K]{'{d}'}.</Why>
      <Say>The rule: entry (a, b) of element [k] goes to global row ID[a], column ID[b]. <b>Entries with the same row and column labels add.</b></Say>
      <div className="picker">
        <button onClick={() => setSelE(Math.max(1, e - 1))} disabled={e <= 1}>◀ previous</button>{' '}
        <b>Adding element {e} of {nE}</b>{' '}
        <button onClick={() => setSelE(Math.min(nE, e + 1))} disabled={e >= nE}>next ▶</button>
      </div>
      <Say>Element {e} connects nodes {el.nodes.join(', ')}, so its DOFs {el.ids.map(dofWord).join(' ')} map to global rows and columns {el.ids.map(x => x + 1).join(', ')}.</Say>
      <Sub n={1} title={`[k] of element ${e} spread out to global size`}>
        {dense ? <MatrixView key={'x' + e} defaultFilter={el.nodes.join(', ')} M={expanded!} rowLabels={labels} colLabels={labels} rowNode={nodeOf} colNode={nodeOf} fill={fill} denom={undefined}
          caption={nd <= 12 ? 'Zero rows and columns are faint; the six DOFs of this element are the only nonzero ones (Logan Eqs. 6.5.20–6.5.21).' : 'Yellow cells are the 36 entries this element touches. Use the filter to focus on one node.'} />
          : <Say>The model has {nd} DOFs, too many to print as a full matrix. The element’s 6 × 6 block is shown with its global labels instead:</Say>}
        {!dense && <MatrixView M={el.k} rowLabels={dofLabels(el.ids)} colLabels={dofLabels(el.ids)} caption={`Global rows/columns ${el.ids.map(x => x + 1).join(', ')}`} />}
      </Sub>
      <Sub n={2} title={`Running sum after elements 1 … ${e}`}>
        {dense ? <MatrixView key={'r' + e} defaultFilter={el.nodes.join(', ')} M={running!} rowLabels={labels} colLabels={labels} rowNode={nodeOf} colNode={nodeOf} fill={fill} caption={`[K] = Σ k⁽ᵉ⁾ for e = 1…${e}. Highlighted: cells just updated by element ${e}.`} />
          : <SparsityView a={a} e={e} />}
      </Sub>
      {worked && <Say>Example: K({worked.row + 1}, {worked.col + 1}) = {worked.parts.map(t => `k⁽${t.e}⁾(${a.elements[t.e - 1].ids.map(dofWord)[t.r]},${a.elements[t.e - 1].ids.map(dofWord)[t.c]}) = ${fmtNum(a.elements[t.e - 1].k.get(t.r, t.c), d.fmt)}`).join('  +  ')} = {fmtNum(a.K.get(worked.row, worked.col), d.fmt)} {u.force}/{u.length}, because elements {worked.parts.map(t => t.e).join(' and ')} both carry the label ({dofWord(worked.row)}, {dofWord(worked.col)}).</Say>}
      <Sub n={3} title="Assembled global [K]">
        {dense ? <MatrixView M={a.Kdense!} rowLabels={labels} colLabels={labels} rowNode={nodeOf} colNode={nodeOf} denom={a.model.analysis === 'planeStress' && a.model.materials.length === 1 ? 1 - a.model.materials[0].nu ** 2 : undefined}
          caption={`[K], ${nd}×${nd}, ${u.force}/${u.length}. It is symmetric and singular until supports are applied (stage 6).`} />
          : <><SparsityView a={a} /><Say>Large model: [K] ({nd}×{nd}) is stored in banded form (half-bandwidth {a.halfBand}); only {(nd * (a.halfBand + 1) / 1e6).toFixed(2)} million numbers instead of {(nd * nd / 1e6).toFixed(1)} million. Use stage 4’s element stepper to see any element’s contribution.</Say></>}
        <Say>{nd <= DENSE_K_MAX ? '' : `Dense display is limited to ${DENSE_K_MAX} DOFs.`}</Say>
      </Sub>
    </div>
  );
}

/* ---------------- Stage 5: loads ---------------- */
export function Stage5({ a }: StageProps) {
  const { n, p, t } = useNum();
  const u = UNIT_INFO[a.model.units];
  const [showAllSrc, setShowAllSrc] = useState(false);
  const labels = useMemoLabels(a.ndof);
  if (!a.valid) return <NotSolved a={a} />;
  const loadedEls = a.elementLoadVectors.map((v, i) => ({ i, v })).filter(x => x.v.some(y => y !== 0));
  const src = showAllSrc ? a.fSources : a.fSources.slice(0, 60);
  return (
    <div>
      <Why>The structure is loaded by three kinds of action: forces applied directly at nodes, tractions spread over an element edge, and body forces spread over the element volume. The finite element equations only understand nodal forces, so every distributed load must first be converted to <b>statically equivalent nodal forces</b>. These are then added into the global force vector {'{F}'} exactly as [k] was added into [K].</Why>
      <Sub n={1} title="Nodal forces">
        {a.nodalLoadTotals.length === 0 ? <Say>No concentrated nodal forces.</Say> :
          <table className="grid"><thead><tr><th>DOF</th><th>force ({u.force})</th></tr></thead><tbody>{a.nodalLoadTotals.slice(0, 100).map(l => <tr key={l.dof}><td>{forceLabel(l.dof).text}</td><td>{t(l.value)}</td></tr>)}</tbody></table>}
      </Sub>
      <Sub n={2} title="Edge (surface traction) loads">
        {a.edgeLoads.length === 0 && <Say>No edge loads.</Say>}
        {a.edgeLoads.slice(0, 12).map(l => (
          <div key={l.index} className="loadcard">
            <Say><b>Edge load {l.index}</b> on element {l.element}, edge {l.n1}–{l.n2}: length L = {t(l.L)} {u.length}, thickness t = {t(l.t)}. Outward normal = ({t(l.normal[0])}, {t(l.normal[1])}){l.mode === 'normal' ? <>, tangent = ({t(l.tangent[0])}, {t(l.tangent[1])})</> : null}.</Say>
            <Eq tex={`\\{f_s\\}=\\int_S [N_s]^T\\{T\\}\\,dS = t\\int_0^L \\begin{bmatrix}N_1&0\\\\0&N_1\\\\N_2&0\\\\0&N_2\\end{bmatrix}\\begin{Bmatrix}p_x(s)\\\\p_y(s)\\end{Bmatrix}ds,\\qquad N_1=1-\\tfrac sL,\\ N_2=\\tfrac sL`} />
            {l.mode === 'normal' && <Eq tex={`\\{p\\}=p_n\\{n\\}+p_t\\{\\hat t\\}\;\\Rightarrow\; p_{x}=${n(l.raw.a1)}(${n(l.normal[0])})+${p(l.raw.b1)}(${n(l.tangent[0])})=${n(l.p1[0])},\; p_{y}=${n(l.raw.a1)}(${n(l.normal[1])})+${p(l.raw.b1)}(${n(l.tangent[1])})=${n(l.p1[1])}\;(\\text{at node }${l.n1})`} />}
            {l.uniform ? <>
              <Eq tex={`\\text{uniform traction: each node gets } \\dfrac{p\\,t\\,L}{2}`} />
              <Eq tex={`f_{${l.n1}x}=f_{${l.n2}x}=\\dfrac{(${n(l.p1[0])})(${n(l.t)})(${n(l.L)})}{2}=${n(l.f1[0])},\\qquad f_{${l.n1}y}=f_{${l.n2}y}=\\dfrac{(${n(l.p1[1])})(${n(l.t)})(${n(l.L)})}{2}=${n(l.f1[1])}`} />
            </> : <>
              <Eq tex={`\\text{linear } p_1\\to p_2:\; f_1=\\dfrac{tL(2p_1+p_2)}{6},\\quad f_2=\\dfrac{tL(p_1+2p_2)}{6}`} />
              {([0, 1] as const).map(c => <Eq key={c} tex={`f_{${l.n1}${'xy'[c]}}=\\dfrac{(${n(l.t)})(${n(l.L)})(2(${n(l.p1[c])})+${p(l.p2[c])})}{6}=${n(l.f1[c])},\\quad f_{${l.n2}${'xy'[c]}}=\\dfrac{(${n(l.t)})(${n(l.L)})((${n(l.p1[c])})+2${p(l.p2[c])})}{6}=${n(l.f2[c])}`} />)}
            </>}
            <Say>Check: the forces add up to the total load on the edge, ({t(l.resultant[0])}, {t(l.resultant[1])}) {u.force}.</Say>
          </div>
        ))}
        {a.edgeLoads.length > 12 && <Say>… and {a.edgeLoads.length - 12} more edge loads (see the table of contributions below).</Say>}
      </Sub>
      <Sub n={3} title="Body forces">
        {a.bodyLoads.length === 0 ? <Say>No body force.</Say> : <>
          <Eq tex={`\\text{each node of element } e \\text{ receives } \\dfrac{X_b\\,t\\,A}{3},\\ \\dfrac{Y_b\\,t\\,A}{3}`} />
          {a.bodyLoads.slice(0, 6).map(b => (
            <Eq key={b.element} tex={`\\text{element }${b.element}:\; \\dfrac{(${n(b.xb)})(${n(b.t)})(${n(b.A)})}{3}=${n(b.fx)},\\quad \\dfrac{(${n(b.yb)})(${n(b.t)})(${n(b.A)})}{3}=${n(b.fy)}\;\;(\\text{total weight } ${n(b.weight[1])})`} />
          ))}
          {a.bodyLoads.length > 6 && <Say>… the same formula for the other {a.bodyLoads.length - 6} elements.</Say>}
        </>}
      </Sub>
      <Sub n={4} title="Element load vectors {f}⁽ᵉ⁾ (edge + body)">
        {loadedEls.length === 0 ? <Say>No element has distributed loads.</Say> :
          loadedEls.slice(0, 6).map(x => {
            const el = a.elements[x.i];
            return <VectorView key={x.i} values={x.v} labels={dofLabels(el.ids).map(l => ({ tex: `f_{${l.tex}}`, text: l.text }))} caption={`{f} of element ${el.e} (DOFs ${el.ids.map(dofWord).join(' ')})`} />;
          })}
        {loadedEls.length > 6 && <Say>… and {loadedEls.length - 6} more elements.</Say>}
      </Sub>
      <Sub n={5} title="Assembled global force vector {F}">
        <VectorView values={a.F} labels={labels} caption={`{F} (${u.force}) = applied nodal loads + edge-load nodal forces + body-force nodal forces. Entries at supported DOFs will also contain the unknown reactions in stage 6.`} />
        {a.fSources.length > 0 && <>
          <table className="grid"><thead><tr><th>DOF</th><th>from</th><th>amount ({u.force})</th></tr></thead>
            <tbody>{src.map((s, i) => <tr key={i}><td>{forceLabel(s.dof).text}</td><td>{s.label}</td><td>{t(s.value)}</td></tr>)}</tbody></table>
          {a.fSources.length > 60 && !showAllSrc && <button className="link" onClick={() => setShowAllSrc(true)}>Show all {a.fSources.length} contributions</button>}
        </>}
      </Sub>
    </div>
  );
}
function useMemoLabels(nd: number) { return useMemo(() => Array.from({ length: nd }, (_, i) => forceLabel(i)), [nd]); }

/* ---------------- Stage 6: boundary conditions ---------------- */
function symVec(items: string[], labels: string[], strike?: Set<number>) {
  const rows = items.map((s, i) => `\\scriptstyle ${labels[i]} & ${strike?.has(i) ? `\\textcolor{#dc2626}{\\cancel{${s}}}` : s}`);
  return `\\left\\{\\begin{array}{r|r}${rows.join('\\\\')}\\end{array}\\right\\}`;
}
export function Stage6({ a }: StageProps) {
  const { n } = useNum();
  const u = UNIT_INFO[a.model.units];
  const nd = a.ndof;
  const conSet = useMemo(() => new Set(a.constrained.map(c => c.dof)), [a]);
  const labels = useMemo(() => dofLabels(Array.from({ length: nd }, (_, i) => i)), [nd]);
  const nodeOf = useMemo(() => Array.from({ length: nd }, (_, i) => Math.floor(i / 2) + 1), [nd]);
  if (!a.valid) return <NotSolved a={a} />;
  const small = nd <= 12;
  const fl = a.free.map(dofLabel), cl = a.constrained.map(c => dofLabel(c.dof));
  const val = new Map(a.constrained.map(c => [c.dof, c.value]));
  return (
    <div>
      <Why>Without supports the structure is free to float away (and [K] is singular, so {'{F}'} = [K]{'{d}'} has no solution). At a supported DOF the displacement is known (usually 0) and the force (the reaction) is unknown. We split the equations into free and constrained DOFs, solve the free ones, and recover the reactions afterwards.</Why>
      <Say>Constrained (known displacement) DOFs: <b>{a.constrained.length === 0 ? 'none' : a.constrained.filter(c => !c.ignoredNode).map(c => dofWord(c.dof) + (c.value ? ` = ${n(c.value)}` : ' = 0')).join(', ') || 'none'}</b>. Free DOFs ({a.free.length}): {a.free.length <= 40 ? a.free.map(dofWord).join(', ') : `${a.free.slice(0, 40).map(dofWord).join(', ')} …`}.
        {a.constrained.some(c => c.ignoredNode) && ' DOFs of unconnected nodes are also held at zero and ignored.'}</Say>
      {!a.stability.stable && <NotSolved a={a} />}
      <Sub n={1} title="Full equations with unknown reactions">
        {small ? <Eq tex={`${symVec(Array.from({ length: nd }, (_, i) => conSet.has(i) ? `R_{${Math.floor(i / 2) + 1}${i % 2 ? 'y' : 'x'}}` : n(a.F[i])), Array.from({ length: nd }, (_, i) => forceTex(i)))}=[K]${symVec(Array.from({ length: nd }, (_, i) => conSet.has(i) ? n(val.get(i) ?? 0) : dofTex(i)), Array.from({ length: nd }, (_, i) => dofTex(i)))}`} />
          : <Say>With {nd} DOFs the vectors are listed instead: rows of {'{F}'} at constrained DOFs hold reactions R, rows of {'{d}'} at constrained DOFs are known.</Say>}
        <Say>For each supported DOF the force on the left is an unknown <b>reaction R</b> (plus any load applied there) and the displacement on the right is known.</Say>
      </Sub>
      <Sub n={2} title="Strike out the constrained rows and columns">
        {a.Kdense && <MatrixView M={a.Kdense} rowLabels={labels} colLabels={labels} rowNode={nodeOf} colNode={nodeOf} strikeRows={conSet} strikeCols={conSet} caption="Struck-through rows and columns belong to constrained DOFs; what remains is the reduced stiffness matrix [K_ff]." />}
        {!a.Kdense && <Say>The full matrix is not printed for large models (see stage 4’s sparsity view); the reduced system has {a.free.length} equations.</Say>}
      </Sub>
      {a.hasPrescribed && <Sub n="2b" title="Nonzero prescribed displacements: move K_fc d_c to the right-hand side">
        <Eq tex={`[K_{ff}]\\{d_f\\}=\\{F_f\\}-[K_{fc}]\\{d_c\\}`} />
        <VectorView values={a.shift} labels={fl} caption="[K_fc]{d_c} (what the known displacements already push on each free DOF)" />
      </Sub>}
      <Sub n={3} title="Reduced equations (Logan Eq. 6.5.24)">
        <Eq tex={`[K_{ff}]\\{d_f\\}=\\{F_f\\}${a.hasPrescribed ? '-[K_{fc}]\\{d_c\\}' : ''}`} />
        {a.free.length === 0 ? <Say>Every DOF is constrained, so there is nothing to solve.</Say> : <>
          {a.free.length <= 200
            ? <MatrixView M={Matrix.fromRows(a.free.map(i => a.free.map(j => a.K.get(i, j))))} rowLabels={fl} colLabels={fl} rowNode={a.free.map(g => Math.floor(g / 2) + 1)} colNode={a.free.map(g => Math.floor(g / 2) + 1)} caption={`[K_ff] (${a.free.length}×${a.free.length}, ${u.force}/${u.length})`} />
            : <Say>[K_ff] is {a.free.length}×{a.free.length} ({u.force}/{u.length}): too large to print. It is simply [K] with the constrained rows and columns removed (see the sparsity view in step 4).</Say>}
          <VectorView values={a.rhs} labels={a.free.map(forceLabel)} caption={`right-hand side ${a.hasPrescribed ? '{F_f} − [K_fc]{d_c}' : '{F_f}'} (${u.force})`} />
        </>}
      </Sub>
      {a.free.length > 0 && a.constrained.filter(c => !c.ignoredNode).length > 0 && a.free.length <= 12 && a.constrained.length <= 12 && (
        <Sub n={4} title="The four blocks of [K]">
          <MatrixView M={Matrix.fromRows(a.free.map(i => a.constrained.map(j => a.K.get(i, j.dof))))} rowLabels={fl} colLabels={cl} caption="K_fc (free rows, constrained columns)" />
          <MatrixView M={Matrix.fromRows(a.constrained.map(i => a.free.map(j => a.K.get(i.dof, j))))} rowLabels={cl} colLabels={fl} caption="K_cf (constrained rows, free columns): used for the reactions in stage 8" />
          <MatrixView M={Matrix.fromRows(a.constrained.map(i => a.constrained.map(j => a.K.get(i.dof, j.dof))))} rowLabels={cl} colLabels={cl} caption="K_cc" />
        </Sub>
      )}
    </div>
  );
}
export { INVERSE_MAX };
