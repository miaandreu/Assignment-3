import { useMemo } from 'react';
import type { Analysis } from '../fem/analyze';
import { UNIT_INFO } from '../model/types';
import { Say, Sub, dofWord, idLabel } from './common';
import { SparsityView } from './stages2';
import { dofLabels, forceLabel, MatrixView, useNum, VectorView } from './Tex';

/** Selected-element inspector (assignment §2.4): geometry, β/γ, [B], [D], [k], ID array, and its highlighted share of global [K] and {F}. */
export function Inspector({ a, e }: { a: Analysis; e: number }) {
  const { n, t } = useNum();
  const el = a.elements[e - 1];
  const nd = a.ndof;
  const touched = useMemo(() => { const s = new Set<number>(); el?.ids.forEach(i => el.ids.forEach(j => s.add(i * nd + j))); return s; }, [el, nd]);
  const fill = useMemo(() => (i: number, j: number) => (touched.has(i * nd + j) ? '#fde68a' : undefined), [touched, nd]);
  const idSet = useMemo(() => new Set(el?.ids ?? []), [el]);
  const labels = useMemo(() => dofLabels(Array.from({ length: nd }, (_, i) => i)), [nd]);
  const nodeOf = useMemo(() => Array.from({ length: nd }, (_, i) => Math.floor(i / 2) + 1), [nd]);
  if (!a.valid || !el) return <Say>Select a triangle in the mesh view (or fix the input errors) to inspect it.</Say>;
  const u = UNIT_INFO[a.model.units];
  const r = a.results[e - 1];
  const fvec = a.elementLoadVectors[e - 1];
  return (
    <div>
      <Say><b>Element {e}</b>: nodes {el.nodes.join(', ')}; area A = {t(el.shape.A)} {u.length}²; thickness t = {t(el.t)}; material {el.mat.name} (E = {t(el.mat.E)}, ν = {t(el.mat.nu)}); {a.model.analysis === 'planeStress' ? 'plane stress' : 'plane strain'}.</Say>
      <Say>ID array (global DOFs): [{el.ids.map(d => d + 1).join(', ')}] = {idLabel(el.ids)}.</Say>
      <table className="grid compact"><thead><tr><th></th><th>i</th><th>j</th><th>m</th></tr></thead><tbody>
        <tr><td>node</td>{el.nodes.map((x, k) => <td key={k}>{x}</td>)}</tr>
        <tr><td>x, y</td>{el.pts.map((q, k) => <td key={k}>{t(q.x)}, {t(q.y)}</td>)}</tr>
        <tr><td>β = y<sub>j</sub>−y<sub>m</sub>…</td>{el.shape.beta.map((x, k) => <td key={k}>{t(x)}</td>)}</tr>
        <tr><td>γ = x<sub>m</sub>−x<sub>j</sub>…</td>{el.shape.gamma.map((x, k) => <td key={k}>{t(x)}</td>)}</tr></tbody></table>
      <Sub title="[B] × 2A"><MatrixView M={el.Bint} colLabels={dofLabels(el.ids)} noFactor caption={`[B] = this ÷ ${n(el.shape.A2)} (constant over the element)`} /></Sub>
      <Sub title="[D]"><MatrixView M={el.D.D} denom={a.model.analysis === 'planeStress' ? 1 - el.mat.nu ** 2 : undefined} /></Sub>
      <Sub title="[k] = t A [B]ᵀ[D][B]"><MatrixView M={el.k} rowLabels={dofLabels(el.ids)} colLabels={dofLabels(el.ids)} /></Sub>
      <Sub title="Where [k] lands in global [K] (yellow)">
        {a.Kdense ? <MatrixView key={e} defaultFilter={el.nodes.join(', ')} M={a.Kdense} rowLabels={labels} colLabels={labels} rowNode={nodeOf} colNode={nodeOf} fill={fill} caption="Highlighted cells receive this element’s entries." /> : <SparsityView a={a} e={e} />}
      </Sub>
      <Sub title="This element’s share of {F} (edge + body loads)">
        <VectorView values={Array.from(fvec)} labels={dofLabels(el.ids).map(l => ({ tex: `f_{${l.tex}}`, text: l.text }))} />
        {a.F.length <= 24 && <VectorView values={a.F} labels={Array.from({ length: nd }, (_, i) => forceLabel(i))} fill={i => (idSet.has(i) ? '#fde68a' : undefined)} caption="Global {F}; yellow rows are this element’s DOFs." />}
        <Say>{a.fSources.filter(s => s.label.includes(`element ${e}`)).map(s => `${forceLabel(s.dof).text}: ${n(s.value)} (${s.label})`).join('; ') || 'No distributed load acts on this element.'}</Say>
      </Sub>
      {a.solved && r && <Sub title="Results">
        <Say>{`{d}ᵉ = [${r.dLocal.map(v => n(v)).join(', ')}]`}</Say>
        <Say>ε = (εx {t(r.eps.ex)}, εy {t(r.eps.ey)}, γxy {t(r.eps.gxy)}); σ = (σx {t(r.sx)}, σy {t(r.sy)}, τxy {t(r.txy)}) {u.stress}{a.model.analysis === 'planeStrain' ? `, σz = ${n(r.sz)}` : ''}; σ1 = {t(r.pr.s1)}, σ2 = {t(r.pr.s2)}, σvm = {t(r.vm)}.</Say></Sub>}
      <span className="muted">{el.ids.map(dofWord).join(' ')}</span>
    </div>
  );
}
