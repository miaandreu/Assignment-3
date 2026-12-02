import { useState } from 'react';
import { Matrix } from '../linalg';
import { INVERSE_MAX } from '../fem/analyze';
import { UNIT_INFO } from '../model/types';
import { ElementPicker, Eq, NotSolved, Say, Sub, Why, dofWord, idLabel, type StageProps } from './common';
import { dofLabel, dofLabels, forceLabel, matrixTex, MatrixView, Tex, useDisplay, useNum, VectorView } from './Tex';
import { fmtNum } from './format';

/* ---------------- Stage 7: solve ---------------- */
function augTex(rows: number[][], fmt: ReturnType<typeof useDisplay>['fmt'], labels: string[]) {
  const n = rows.length;
  const f = (v: number) => (Math.abs(v) < 1e-12 ? '0' : fmtTexLocal(v, fmt));
  return `\\left[\\begin{array}{r|${'r'.repeat(n)}|r}${['', ...labels.map(l => `\\scriptstyle ${l}`), '\\scriptstyle \\text{rhs}'].join(' & ')}\\\\\\hline ${rows.map((r, i) => `\\scriptstyle R${i + 1} & ` + r.slice(0, n).map(f).join(' & ') + ' & ' + f(r[n])).join('\\\\')}\\end{array}\\right]`;
}
import { fmtTex as fmtTexLocal } from './format';

export function Stage7({ a }: StageProps) {
  const { n, p, t } = useNum();
  const d = useDisplay();
  const u = UNIT_INFO[a.model.units];
  const [expand, setExpand] = useState(false);
  const [view, setView] = useState<'gauss' | 'inverse'>('gauss');
  const [dispFilter, setDispFilter] = useState('');
  if (!a.solved) return <NotSolved a={a} />;
  const nf = a.free.length;
  const fl = a.free.map(dofLabel);
  const tr = a.trace;
  const showCols = tr ? (expand || nf <= 12 ? tr.columns : tr.columns.slice(0, 4)) : [];
  const allD = Array.from({ length: a.model.nodes.length }, (_, i) => i + 1);
  const wanted = new Set(dispFilter.split(/[,\s]+/).map(s => parseInt(s, 10)).filter(Number.isFinite));
  const rowsD = allD.filter(k => wanted.size === 0 || wanted.has(k));
  return (
    <div>
      <Why>The reduced system [K_ff]{'{d_f}'} = {'{F_f}'} is a set of simultaneous linear equations. By hand we solve it with Gaussian elimination: use each pivot row to eliminate the unknown below it (forward elimination), then solve upward (back substitution). The textbook writes the same thing as {'{d} = [K]⁻¹{F}'}.</Why>
      <Sub n={1} title="Reduced system">
        {nf <= 200 ? <MatrixView M={Matrix.fromRows(a.free.map(i => a.free.map(j => a.K.get(i, j))))} rowLabels={fl} colLabels={fl} rowNode={a.free.map(g => Math.floor(g / 2) + 1)} colNode={a.free.map(g => Math.floor(g / 2) + 1)} caption="[K_ff]" />
          : <Say>[K_ff] is {nf}×{nf}: too large to print.</Say>}
        {nf <= 200 && <VectorView values={a.rhs} labels={a.free.map(forceLabel)} caption={`right-hand side (${u.force})`} />}
      </Sub>
      {a.solveMethod === 'gauss-trace' && tr && nf > 0 && <>
        <div className="picker"><button className={view === 'gauss' ? 'active' : ''} onClick={() => setView('gauss')}>Gaussian elimination</button>{' '}
          {a.Kinv && <button className={view === 'inverse' ? 'active' : ''} onClick={() => setView('inverse')}>Textbook view: d = K⁻¹F</button>}</div>
        {view === 'gauss' && <>
          <Sub n={2} title="Forward elimination (row operations)">
            <Say>We keep the equation [A | b]. For column k we choose the largest available pivot, swap it up if needed, then subtract a multiple of the pivot row from every row below it.</Say>
            {d.fmt.digits < 3 && <Say>(Increase the significant figures in the header if the row operations look inexact.)</Say>}
            {showCols.map(c => (
              <div key={c.k} className="gstep">
                <Say><b>Column {c.k + 1} ({dofWord(a.free[c.k])}):</b> pivot = {t(c.pivot)}{c.swappedWith !== null ? ` (rows ${c.k + 1} and ${c.swappedWith + 1} were swapped to get the largest pivot)` : ''}.{' '}
                  {c.ops.length === 0 ? 'Nothing below the pivot to eliminate.' : c.ops.slice(0, 8).map(o => `R${o.row + 1} ← R${o.row + 1} − (${fmtNum(o.factor, d.fmt)})·R${c.k + 1}`).join(';  ') + (c.ops.length > 8 ? `; … (${c.ops.length - 8} more)` : '')}</Say>
                {c.aug && <Eq tex={augTex(c.aug, d.fmt, fl.map(l => l.tex))} />}
              </div>
            ))}
            {nf > 12 && !expand && tr.columns.length > 4 && <button className="link" onClick={() => setExpand(true)}>Expand all {tr.columns.length} columns (summaries only: this system has {nf} unknowns)</button>}
          </Sub>
          <Sub n={3} title="Back substitution">
            {(expand || nf <= 12 ? tr.back : tr.back.slice(0, 6)).map(b => (
              <Eq key={b.row} tex={`${fl[b.row].tex}=\\dfrac{${n(b.rhs)}${b.terms.slice(0, 6).map(t => `-${p(t.coef)}${p(t.x)}`).join('')}${b.terms.length > 6 ? '-\\cdots' : ''}}{${n(b.diag)}}=${n(b.x)}`} />
            ))}
            {nf > 12 && !expand && <Say>… {nf - 6} more rows (expand above).</Say>}
          </Sub>
        </>}
        {view === 'inverse' && a.Kinv && <Sub n={2} title="{d_f} = [K_ff]⁻¹ {F_f}">
          <MatrixView M={a.Kinv} rowLabels={fl} colLabels={a.free.map(forceLabel)} caption={`[K_ff]⁻¹ (shown for up to ${INVERSE_MAX} free DOFs)`} />
          <VectorView values={a.free.map(g => a.d[g])} labels={fl} caption="d_f = K⁻¹ F_f" />
        </Sub>}
      </>}
      {a.solveMethod === 'banded-cholesky' && <Sub n={2} title="Solving a large system">
        <Say>This reduced system has {nf} equations, too many to eliminate row by row on screen. The tool solves it with a <b>banded Cholesky factorisation</b> ([K_ff] = L Lᵀ, then forward and back substitution), which uses only the {a.halfBand}-wide band of non-zeros. It is the same mathematics as Gaussian elimination (for a symmetric positive-definite matrix) and is fast and deterministic. For a hand-style walkthrough, use a smaller mesh (≤ {60} free DOFs).</Say>
      </Sub>}
      <Sub n={4} title="Nodal displacements">
        <Say>Constrained DOFs keep their prescribed values. Units: {u.length}.</Say>
        {a.model.nodes.length > 15 && <label className="filter">Show only node(s): <input value={dispFilter} onChange={e => setDispFilter(e.target.value)} placeholder="e.g. 3, 4" size={14} /></label>}
        <div className="scroll-y"><table className="grid"><thead><tr><th>node</th><th>u (x) {u.length}</th><th>v (y) {u.length}</th><th>|u|</th></tr></thead>
          <tbody>{rowsD.slice(0, 300).map(k => { const ux = a.d[2 * (k - 1)], uy = a.d[2 * k - 1]; return <tr key={k}><td>{k}</td><td>{fmtNum(ux, d.fmt)}</td><td>{fmtNum(uy, d.fmt)}</td><td>{fmtNum(Math.hypot(ux, uy), d.fmt)}</td></tr>; })}</tbody></table></div>
        {a.model.units === 'lb-in' && a.model.nodes.length <= 8 && <Say>In micro-units: {rowsD.map(k => `u${k} = ${fmtNum(a.d[2 * (k - 1)] * 1e6, d.fmt)}, v${k} = ${fmtNum(a.d[2 * k - 1] * 1e6, d.fmt)}`).join('; ')} (×10⁻⁶ in), which is how Logan quotes them.</Say>}
        <BarCheck a={a} />
      </Sub>
    </div>
  );
}

/** Sanity note for the textbook plate: the 1-D bar estimate PL/AE. */
function BarCheck({ a }: { a: StageProps['a'] }) {
  const m = a.model;
  if (!(m.analysis === 'planeStress' && m.units === 'lb-in' && m.nodes.length === 4 && m.elements.length === 2 && m.materials[0].E === 30e6)) return null;
  return <Say>Sanity check (Logan): a 1-D bar estimate of the end displacement is δ = PL/(AE) = (10,000)(20)/((10)(30×10⁶)) = 670×10⁻⁶ in, close to the finite-element u₃ and u₄ (a coarse mesh and the clamped edge make the plate a bit stiffer in places).</Say>;
}

/* ---------------- Stage 8: reactions ---------------- */
export function Stage8({ a }: StageProps) {
  const { n, p, t } = useNum();
  const u = UNIT_INFO[a.model.units];
  const [pick, setPick] = useState(0);
  if (!a.solved) return <NotSolved a={a} />;
  const R = a.reactions[Math.min(pick, a.reactions.length - 1)];
  const eq = a.equilibrium!;
  return (
    <div>
      <Why>Reactions were deliberately left out of the solve. Now that all displacements are known, the rows we struck out give them back: {'{R}'} = [K_cf]{'{d_f}'} + [K_cc]{'{d_c}'} − {'{F_c}'}. Reactions must balance the applied loads: that is the best correctness check of the whole calculation.</Why>
      <Eq tex={`\\{R\\}=[K_{cf}]\\{d_f\\}+[K_{cc}]\\{d_c\\}-\\{F_c\\}`} />
      {a.reactions.length === 0 ? <Say>The model has no supports, so there are no reactions.</Say> : <>
        <div className="picker"><label>Show the row-by-row product for: <select value={Math.min(pick, a.reactions.length - 1)} onChange={e => setPick(+e.target.value)}>
          {a.reactions.slice(0, 400).map((r, i) => <option key={i} value={i}>R{Math.floor(r.dof / 2) + 1}{r.dof % 2 ? 'y' : 'x'}</option>)}</select></label></div>
        <Eq tex={`R_{${Math.floor(R.dof / 2) + 1}${R.dof % 2 ? 'y' : 'x'}}=\\sum_j K_{${R.dof + 1},j}\\,d_j-F_{${R.dof + 1}}=${R.terms.slice(0, 12).map((t, i) => `${i ? '+' : ''}(${n(t.k)})${p(t.d)}`).join('')}${R.terms.length > 12 ? '+\\cdots' : ''}-${p(R.Fc)}=${n(R.value)}`} />
        <Say>Only the nonzero entries of row {R.dof + 1} of [K] contribute (the DOFs of the elements around this node). Terms with d = 0 (supported DOFs) vanish.</Say>
        <div className="scroll-y"><table className="grid"><thead><tr><th>reaction</th><th>value ({u.force})</th></tr></thead>
          <tbody>{a.reactions.slice(0, 400).map(r => <tr key={r.dof}><td>R{Math.floor(r.dof / 2) + 1}{r.dof % 2 ? 'y' : 'x'}</td><td>{t(r.value)}</td></tr>)}</tbody></table></div>
      </>}
      <Sub title="Global equilibrium check">
        <Eq tex={`\\sum R_x+\\sum F_x=${n(eq.sumRx)}+${n(eq.sumFx)}=${n(eq.resx)},\\qquad \\sum R_y+\\sum F_y=${n(eq.sumRy)}+${n(eq.sumFy)}=${n(eq.resy)}`} />
        <div className={'banner ' + (eq.ok ? 'ok' : 'err')}>{eq.ok ? 'Equilibrium satisfied: the reactions balance the applied loads (to rounding).' : 'Equilibrium is NOT satisfied. Check for inconsistent prescribed displacements or rounding of the input.'}</div>
        {a.model.bodyForce.yb !== 0 && <Say>With self-weight, ΣR<sub>y</sub> equals the total weight = {t(Math.abs(a.bodyLoads.reduce((s, b) => s + b.weight[1], 0)))} {u.force} (the sign shows reactions push up against gravity).</Say>}
      </Sub>
    </div>
  );
}

/* ---------------- Stage 9: strains ---------------- */
export function Stage9(p: StageProps) {
  const { a, selE } = p;
  const { n, p: pr, t } = useNum();
  const d = useDisplay();
  if (!a.solved) return <NotSolved a={a} />;
  const k = Math.min(selE, a.elements.length) - 1;
  const el = a.elements[k], r = a.results[k];
  const u = UNIT_INFO[a.model.units];
  return (
    <div>
      <Why>Displacements tell us how the corners moved; strains tell us how much the material is stretched or sheared. For one element we pick its six nodal displacements out of the global vector (using the ID array) and multiply by [B]. Since [B] is constant, so is the strain.</Why>
      <ElementPicker {...p} />
      <Eq tex={`\\{\\varepsilon\\}=\\begin{Bmatrix}\\varepsilon_x\\\\\\varepsilon_y\\\\\\gamma_{xy}\\end{Bmatrix}=[B]\\{d\\}^{(e)}`} />
      <Say>Element {el.e} has nodes {el.nodes.join(', ')}; pull its DOFs ({idLabel(el.ids)}) from the global displacement vector:</Say>
      <VectorView values={r.dLocal} labels={dofLabels(el.ids)} caption={`{d}⁽${el.e}⁾ (${u.length})`} />
      <Eq tex={`\\{\\varepsilon\\}=\\dfrac{1}{${n(el.shape.A2)}}${matrixTex(el.Bint, { fmt: d.fmt })}\\begin{Bmatrix}${r.dLocal.map(pr).join('\\\\')}\\end{Bmatrix}`} />
      <Eq tex={`\\varepsilon_x=${n(r.eps.ex)},\\quad \\varepsilon_y=${n(r.eps.ey)},\\quad \\gamma_{xy}=${n(r.eps.gxy)}\\quad(\\text{dimensionless})`} />
      <Say>{a.model.analysis === 'planeStress'
        ? <>Plane stress: there is also an out-of-plane strain ε<sub>z</sub> = −ν(σ<sub>x</sub> + σ<sub>y</sub>)/E = {t(r.eps.ez)} (see stage 10); it is not part of [B].</>
        : <>Plane strain: by definition ε<sub>z</sub> = 0 (and γ<sub>xz</sub> = γ<sub>yz</sub> = 0).</>}</Say>
      <Say>Reading the result: ε<sub>x</sub> &gt; 0 means the element is stretched in x; γ<sub>xy</sub> is the change in the right angle between the x and y directions (engineering shear strain).</Say>
      <AllTable a={a} cols={[['εx', r => r.eps.ex], ['εy', r => r.eps.ey], ['γxy', r => r.eps.gxy]]} />
    </div>
  );
}

function AllTable({ a, cols }: { a: StageProps['a']; cols: [string, (r: StageProps['a']['results'][number]) => number][] }) {
  const d = useDisplay();
  const [all, setAll] = useState(false);
  const rows = all ? a.results : a.results.slice(0, 30);
  return (
    <Sub title={`All elements (${a.results.length})`}>
      <div className="scroll-y"><table className="grid"><thead><tr><th>element</th>{cols.map(c => <th key={c[0]}>{c[0]}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr key={r.e}><td>{r.e}</td>{cols.map(c => <td key={c[0]}>{fmtNum(c[1](r), d.fmt)}</td>)}</tr>)}</tbody></table></div>
      {a.results.length > 30 && !all && <button className="link" onClick={() => setAll(true)}>Show all {a.results.length}</button>}
    </Sub>
  );
}

/* ---------------- Stage 10: stresses ---------------- */
export function Stage10(p: StageProps) {
  const { a, selE } = p;
  const { n, p: pr, t } = useNum();
  const d = useDisplay();
  if (!a.solved) return <NotSolved a={a} />;
  const k = Math.min(selE, a.elements.length) - 1;
  const el = a.elements[k], r = a.results[k];
  const u = UNIT_INFO[a.model.units];
  const ps = a.model.analysis === 'planeStress';
  const deg = (r.pr.thetaP * 180) / Math.PI;
  return (
    <div>
      <Why>Stress is what a designer checks against material strength. It follows from strain through the constitutive law: {'{σ}'} = [D]{'{ε}'} = [D][B]{'{d}'}. The principal stresses are the largest and smallest normal stresses (no shear), and the von Mises stress condenses the whole stress state into one number to compare with yield.</Why>
      <ElementPicker {...p} />
      <Eq tex={`\\{\\sigma\\}=[D][B]\\{d\\}^{(e)}=[D]\\{\\varepsilon\\}`} />
      <Eq tex={`\\begin{Bmatrix}\\sigma_x\\\\\\sigma_y\\\\\\tau_{xy}\\end{Bmatrix}=${matrixTex(el.D.D, { fmt: d.fmt, factor: d.factor, denom: ps ? 1 - el.mat.nu ** 2 : undefined })}\\begin{Bmatrix}${n(r.eps.ex)}\\\\${n(r.eps.ey)}\\\\${n(r.eps.gxy)}\\end{Bmatrix}=\\begin{Bmatrix}${n(r.sx)}\\\\${n(r.sy)}\\\\${n(r.txy)}\\end{Bmatrix}\\ \\text{${u.stress}}`} />
      <Say>Stresses are constant over element {el.e}. Positive σ is tension.</Say>
      <Sub title={ps ? 'Out-of-plane quantities (plane stress)' : 'Out-of-plane quantities (plane strain)'}>
        {ps
          ? <><Eq tex={`\\sigma_z=0,\\qquad \\varepsilon_z=-\\dfrac{\\nu(\\sigma_x+\\sigma_y)}{E}=-\\dfrac{${n(el.mat.nu)}(${n(r.sx)}+${pr(r.sy)})}{${n(el.mat.E)}}=${n(r.eps.ez)}`} /><Say>The thin plate thins or thickens freely, so there is a strain in z but no stress.</Say></>
          : <><Eq tex={`\\varepsilon_z=0,\\qquad \\sigma_z=\\nu(\\sigma_x+\\sigma_y)=${n(el.mat.nu)}(${n(r.sx)}+${pr(r.sy)})=${n(r.sz)}`} /><Say>The body cannot strain along z, so a stress σ<sub>z</sub> develops (this is what makes plane strain stiffer than plane stress).</Say></>}
      </Sub>
      <Sub title="Principal stresses (Logan Eqs. 6.5.35 and 6.5.36)">
        <Eq tex={`\\sigma_{1,2}=\\dfrac{\\sigma_x+\\sigma_y}{2}\\pm\\sqrt{\\left(\\dfrac{\\sigma_x-\\sigma_y}{2}\\right)^2+\\tau_{xy}^2}=${n(r.pr.center)}\\pm\\sqrt{(${n((r.sx - r.sy) / 2)})^2+(${n(r.txy)})^2}`} />
        <Eq tex={`\\sigma_1=${n(r.pr.center)}+${n(r.pr.radius)}=${n(r.pr.s1)},\\qquad \\sigma_2=${n(r.pr.center)}-${n(r.pr.radius)}=${n(r.pr.s2)}\\ \\text{${u.stress}}`} />
        <Eq tex={`\\theta_p=\\tfrac12\\tan^{-1}\\!\\dfrac{2\\tau_{xy}}{\\sigma_x-\\sigma_y}=\\tfrac12\\tan^{-1}\\!\\dfrac{2(${n(r.txy)})}{${n(r.sx)}-${pr(r.sy)}}=${n(deg)}^\\circ`} />
        <Say>σ<sub>1</sub> acts at θ<sub>p</sub> = {t(deg)}° from the x axis; σ<sub>2</sub> acts 90° from it. {!ps && 'In plane strain σz is a third principal stress.'}</Say>
      </Sub>
      <Sub title="von Mises stress (Eq. 6.5.37b)">
        <Eq tex={`\\sigma_{vm}=\\sqrt{\\tfrac12\\left[(\\sigma_x-\\sigma_y)^2+(\\sigma_y-\\sigma_z)^2+(\\sigma_z-\\sigma_x)^2\\right]+3\\tau_{xy}^2}=${n(r.vm)}\\ \\text{${u.stress}}`} />
        <Say>{ps ? 'σz = 0 in plane stress.' : `σz = ${n(r.sz)} is included because it is nonzero in plane strain.`} Yielding is predicted when σ<sub>vm</sub> reaches the yield strength.</Say>
      </Sub>
      <AllTable a={a} cols={[['σx', r => r.sx], ['σy', r => r.sy], ['τxy', r => r.txy], ['σz', r => r.sz], ['σ1', r => r.pr.s1], ['σ2', r => r.pr.s2], ['θp°', r => (r.pr.thetaP * 180) / Math.PI], ['σvm', r => r.vm]]} />
    </div>
  );
}

/* ---------------- Stage 11: visualisation ---------------- */
export function Stage11({ a }: StageProps) {
  if (!a.solved) return <NotSolved a={a} />;
  const dmax = Math.max(...Array.from(a.d, Math.abs));
  const u = UNIT_INFO[a.model.units];
  return (
    <div>
      <Why>Numbers are hard to judge; pictures show whether the answer is believable. The deformed shape should look like the loads and supports say it should; stress contours show where the material works hardest.</Why>
      <Say>The mesh view in the centre now shows the <b>original mesh (dashed)</b> and the <b>deformed mesh (solid)</b>. Displacements are tiny compared with the geometry, so they are magnified by a <b>scale factor</b> that you can change with the slider above the mesh (it is always stated on the plot). Largest nodal displacement: {fmtNum(dmax, { mode: 'sig', digits: 4 })} {u.length}.</Say>
      <Say>Choose a quantity to colour each element: σx, σy, τxy, σ1, σ2, σ von Mises, εx, εy, γxy or |u|. The colour of an element is its (constant) value; the optional “smoothed” view averages the element values at each node (area-weighted) and blends them. It is an <b>averaged</b> picture for readability, not the raw FEM result. Hover over an element or node to read its numbers.</Say>
      <Say>What to look for: do the nodes at supports stay put? Does the structure stretch where you pulled it? Are stress jumps between neighbouring elements large? That suggests the mesh is too coarse (a CST has constant strain, so it needs many small elements where stress changes quickly).</Say>
    </div>
  );
}
export { Tex };
