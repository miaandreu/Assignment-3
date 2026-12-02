import { useMemo } from 'react';
import type { ElementData } from '../fem/analyze';
import { shapeAt } from '../fem/cst';
import { UNIT_INFO } from '../model/types';
import { ElementPicker, Eq, Say, Sub, Why, type StageProps, idLabel, NotSolved } from './common';
import { dofLabels, MatrixView, useDisplay, useNum, type Label } from './Tex';

const BADGE = { planeStress: 'Plane stress', planeStrain: 'Plane strain' } as const;

/* ---------------- Stage 1: model definition ---------------- */
export function Stage1({ a }: StageProps) {
  const m = a.model, u = UNIT_INFO[m.units];
  return (
    <div>
      <Why>Before any matrix is built we must say exactly what is being analysed: the geometry (nodes), how it is cut into triangles (elements), what it is made of, how it is held and how it is loaded. Every later number is computed from this data and from nothing else.</Why>
      <Say>
        <span className={'badge ' + m.analysis}>{BADGE[m.analysis]}</span> model “{m.name}” with <b>{m.nodes.length}</b> nodes, <b>{m.elements.length}</b> triangular elements and <b>{2 * m.nodes.length}</b> degrees of freedom.
        Units: force in {u.force}, length in {u.length}, stress in {u.stress}.
      </Say>
      {m.analysis === 'planeStress'
        ? <Say><b>Plane stress</b> fits a thin plate loaded in its own plane: the faces are free, so σz = 0 (but εz ≠ 0). Thickness t enters the stiffness directly.</Say>
        : <Say><b>Plane strain</b> fits a long body (dam, tunnel, retaining wall) whose cross-section does not change along its length: εz = 0 (but σz ≠ 0). The analysis is for a slice of unit thickness, so t = {m.t} is a “per unit length” value.</Say>}
      {a.notices.map((n, i) => <div key={i} className="banner info">{n}</div>)}
      {a.issues.length > 0 && (
        <Sub title="Checks on your input">
          <ul className="issues">{a.issues.map((i, k) => <li key={k} className={i.severity}><b>{i.severity === 'error' ? 'Error' : i.severity === 'warning' ? 'Warning' : 'Note'}:</b> {i.message}</li>)}</ul>
        </Sub>
      )}
      {a.issues.length === 0 && a.valid && <div className="banner ok">All input checks passed.</div>}
      <Sub title="Materials">
        <table className="grid"><thead><tr><th>#</th><th>name</th><th>E ({u.stress})</th><th>ν</th></tr></thead>
          <tbody>{m.materials.map((x, i) => <tr key={i}><td>{i + 1}</td><td>{x.name}</td><td>{x.E.toLocaleString('en-US')}</td><td>{x.nu}</td></tr>)}</tbody></table>
        <Say>Default thickness t = {m.t} {u.length}{m.analysis === 'planeStrain' ? ' (unit slice)' : ''}.</Say>
      </Sub>
      <Sub title="Nodes and elements">
        {m.nodes.length <= 60
          ? <table className="grid"><thead><tr><th>node</th><th>x</th><th>y</th><th>DOFs</th></tr></thead>
            <tbody>{m.nodes.map((n, i) => <tr key={i}><td>{i + 1}</td><td>{n.x}</td><td>{n.y}</td><td>u{i + 1}, v{i + 1}</td></tr>)}</tbody></table>
          : <Say>{m.nodes.length} nodes (see the Nodes table on the left).</Say>}
        <Say>Elements are listed by their (i, j, m) counterclockwise nodes in stage 2.</Say>
      </Sub>
    </div>
  );
}

/* ---------------- Stage 2: DOF numbering ---------------- */
export function Stage2({ a }: StageProps) {
  const m = a.model;
  return (
    <div>
      <Why>The unknowns of the method are the nodal displacements. Giving every DOF a global number fixes the row and column of [K] it belongs to. Each element then needs an “ID array” that translates its six local DOFs to those global numbers; this is what makes assembly mechanical.</Why>
      <Say>Node <i>n</i> has two translational DOFs: <b>u<sub>n</sub></b> (x direction) is global DOF 2n − 1 and <b>v<sub>n</sub></b> (y direction) is global DOF 2n.</Say>
      {m.nodes.length <= 40 && (
        <table className="grid"><thead><tr><th>node n</th><th>u<sub>n</sub> = DOF 2n−1</th><th>v<sub>n</sub> = DOF 2n</th></tr></thead>
          <tbody>{m.nodes.map((_, i) => <tr key={i}><td>{i + 1}</td><td>{2 * i + 1}</td><td>{2 * i + 2}</td></tr>)}</tbody></table>
      )}
      <Sub title="Connectivity and ID arrays">
        <Say>Each element lists its nodes counterclockwise as (i, j, m). Its ID array is the global DOF numbers in the order u<sub>i</sub> v<sub>i</sub> u<sub>j</sub> v<sub>j</sub> u<sub>m</sub> v<sub>m</sub>.</Say>
        <div className="scroll-y"><table className="grid"><thead><tr><th>element</th><th>entered</th><th>i, j, m (CCW)</th><th>local DOFs</th><th>ID array (global rows/cols)</th></tr></thead>
          <tbody>{a.elements.slice(0, 400).map(e => (
            <tr key={e.e}><td>{e.e}</td><td>{e.entered.join(', ')}</td><td>{e.nodes.join(', ')}{e.reordered && ' ⟲'}</td><td>{idLabel(e.ids)}</td><td>{e.ids.map(d => d + 1).join(', ')}</td></tr>))}</tbody></table></div>
        {a.elements.length > 400 && <Say>Showing the first 400 of {a.elements.length} elements.</Say>}
        {a.elements.length > 0 && <Say>Example: element {a.elements[0].e} connects nodes {a.elements[0].nodes.join(', ')}, so its DOFs {idLabel(a.elements[0].ids)} map to global rows and columns {a.elements[0].ids.map(d => d + 1).join(', ')}.</Say>}
        {a.notices.map((n, i) => <div key={i} className="banner info">{n}</div>)}
      </Sub>
    </div>
  );
}

/* ---------------- Stage 3: element formulation ---------------- */
function ShapePlot({ el, k }: { el: ElementData; k: number }) {
  const cells = useMemo(() => {
    const out: { pts: string; v: number }[] = [];
    const n = 8; const P = el.pts;
    const pt = (a: number, b: number) => ({ x: P[0].x * (1 - a - b) + P[1].x * a + P[2].x * b, y: P[0].y * (1 - a - b) + P[1].y * a + P[2].y * b });
    const v = (p: { x: number; y: number }) => shapeAt(el.shape, p.x, p.y)[k];
    const xs = P.map(p => p.x), ys = P.map(p => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const sc = 90 / Math.max(x1 - x0, y1 - y0, 1e-9);
    const tx = (p: { x: number; y: number }) => `${5 + (p.x - x0) * sc},${95 - (p.y - y0) * sc}`;
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      const tri = (a: [number, number], b: [number, number], c: [number, number]) => {
        const A = pt(a[0] / n, a[1] / n), B = pt(b[0] / n, b[1] / n), C = pt(c[0] / n, c[1] / n);
        const cen = { x: (A.x + B.x + C.x) / 3, y: (A.y + B.y + C.y) / 3 };
        out.push({ pts: [A, B, C].map(tx).join(' '), v: v(cen) });
      };
      tri([i, j], [i + 1, j], [i, j + 1]);
      if (i + j < n - 1) tri([i + 1, j], [i + 1, j + 1], [i, j + 1]);
    }
    return out;
  }, [el, k]);
  return (
    <svg viewBox="0 0 100 100" width={96} height={96} role="img" aria-label={`shape function N${'ijm'[k]}`}>
      {cells.map((c, i) => <polygon key={i} points={c.pts} fill={`hsl(${220 - 220 * c.v}, 70%, ${80 - 35 * c.v}%)`} stroke="none" />)}
    </svg>
  );
}

export function Stage3(p: StageProps) {
  const { a, selE } = p;
  const { n, p: pr, t } = useNum();
  const d = useDisplay();
  const el = a.elements[Math.min(selE, a.elements.length) - 1];
  if (!el) return <NotSolved a={a} />;
  const { shape: s, pts } = el;
  const L = ['i', 'j', 'm'] as const;
  const next = [1, 2, 0], third = [2, 0, 1];
  const ps = a.model.analysis === 'planeStress';
  const u = UNIT_INFO[a.model.units];
  const dofL = dofLabels(el.ids);
  const strikeless: Label[] = dofL;
  return (
    <div>
      <Why>This is the heart of the method: one triangle at a time we build [k], the matrix that says how much force each corner needs for a given set of corner displacements. We do it in the same order as the textbook: geometry → shape functions → [B] → [D] → [k].</Why>
      <ElementPicker {...p} />
      <Say>Element <b>{el.e}</b> connects nodes <b>{el.nodes.join(', ')}</b> (i, j, m){el.reordered ? <> (entered as {el.entered.join(', ')}, which was clockwise, so j and m were swapped)</> : null}. Its six DOFs are {idLabel(el.ids)}. Material: {el.mat.name} (E = {el.mat.E.toLocaleString('en-US')} {u.stress}, ν = {el.mat.nu}); thickness t = {el.t}.</Say>

      <Sub n={1} title="Node coordinates">
        <table className="grid"><thead><tr><th></th><th>node</th><th>x</th><th>y</th></tr></thead>
          <tbody>{pts.map((q, k) => <tr key={k}><td>{L[k]}</td><td>{el.nodes[k]}</td><td>{q.x}</td><td>{q.y}</td></tr>)}</tbody></table>
      </Sub>

      <Sub n={2} title="Area">
        <Eq tex={`2A = x_i(y_j-y_m)+x_j(y_m-y_i)+x_m(y_i-y_j)`} />
        <Eq tex={`2A = ${pr(pts[0].x)}(${n(pts[1].y)}-${pr(pts[2].y)}) + ${pr(pts[1].x)}(${n(pts[2].y)}-${pr(pts[0].y)}) + ${pr(pts[2].x)}(${n(pts[0].y)}-${pr(pts[1].y)}) = ${n(s.A2)}`} />
        <Eq tex={`A = ${n(s.A)}\\ \\text{${u.length}}^2`} />
        <Say>A positive 2A confirms that i → j → m runs counterclockwise. Element quality q = {t(el.q)} (1 = very fat, near 0 = a thin sliver).</Say>
      </Sub>

      <Sub n={3} title="Shape-function coefficients (Logan Eq. 6.2.10)">
        <Eq tex={`\\alpha_i=x_jy_m-y_jx_m,\\quad \\beta_i=y_j-y_m,\\quad \\gamma_i=x_m-x_j\\qquad(\\text{and cyclically for } j,\\,m)`} />
        <div className="coef">
          {([0, 1, 2] as const).map(k => {
            const q = next[k], r = third[k];
            return (
              <Eq key={k} tex={`\\begin{aligned}\\alpha_${L[k]}&=x_${L[q]}y_${L[r]}-y_${L[q]}x_${L[r]}=${pr(pts[q].x)}\\cdot${pr(pts[r].y)}-${pr(pts[q].y)}\\cdot${pr(pts[r].x)}=${n(s.alpha[k])}\\\\ \\beta_${L[k]}&=y_${L[q]}-y_${L[r]}=${n(pts[q].y)}-${pr(pts[r].y)}=${n(s.beta[k])}\\\\ \\gamma_${L[k]}&=x_${L[r]}-x_${L[q]}=${n(pts[r].x)}-${pr(pts[q].x)}=${n(s.gamma[k])}\\end{aligned}`} />
            );
          })}
        </div>
      </Sub>

      <Sub n={4} title="Shape functions">
        <Say>Each N is 1 at its own node, 0 at the other two, and linear in between: N<sub>k</sub> = (α<sub>k</sub> + β<sub>k</sub>x + γ<sub>k</sub>y) / 2A.</Say>
        {([0, 1, 2] as const).map(k => (
          <div key={k} className="shape-row">
            <ShapePlot el={el} k={k} />
            <Eq tex={`N_${L[k]}=\\dfrac{${n(s.alpha[k])}${s.beta[k] < 0 ? '-' : '+'}${n(Math.abs(s.beta[k]))}x${s.gamma[k] < 0 ? '-' : '+'}${n(Math.abs(s.gamma[k]))}y}{${n(s.A2)}}`} />
          </div>
        ))}
        <Say>Checks: Σα = {t(s.alpha.reduce((x, y) => x + y, 0))} = 2A, Σβ = {t(s.beta.reduce((x, y) => x + y, 0))} = 0 and Σγ = {t(s.gamma.reduce((x, y) => x + y, 0))} = 0, so N<sub>i</sub> + N<sub>j</sub> + N<sub>m</sub> = 1 everywhere. At each node the matching N equals 1 and the others 0 (e.g. N<sub>i</sub>(node i) = {t(shapeAt(s, pts[0].x, pts[0].y)[0])}).</Say>
      </Sub>

      <Sub n={5} title="Strain–displacement matrix [B] (3 × 6)">
        <Eq tex={`[B]=\\dfrac{1}{2A}\\begin{bmatrix}\\beta_i&0&\\beta_j&0&\\beta_m&0\\\\0&\\gamma_i&0&\\gamma_j&0&\\gamma_m\\\\\\gamma_i&\\beta_i&\\gamma_j&\\beta_j&\\gamma_m&\\beta_m\\end{bmatrix}`} />
        <MatrixView M={el.Bint} prefix={`[B]=\\dfrac{1}{${n(s.A2)}}`} colLabels={strikeless} rowLabels={[{ tex: '\\varepsilon_x', text: 'εx' }, { tex: '\\varepsilon_y', text: 'εy' }, { tex: '\\gamma_{xy}', text: 'γxy' }]} noFactor caption={`Entries of [B] × 2A = ${n(s.A2)} (so the true [B] is this matrix divided by ${n(s.A2)}, in 1/${u.length}).`} />
        <Say>[B] contains only β, γ and 2A: all constants. It does not depend on x or y, so the strains {'{ε}'} = [B]{'{d}'} and stresses are the <b>same everywhere in the element</b>. That is why this is the <b>constant strain triangle</b> (CST).</Say>
      </Sub>

      <Sub n={6} title={`Constitutive matrix [D], ${ps ? 'plane stress' : 'plane strain'}`}>
        {ps ? <>
          <Eq tex={`[D]=\\dfrac{E}{1-\\nu^2}\\begin{bmatrix}1&\\nu&0\\\\\\nu&1&0\\\\0&0&\\frac{1-\\nu}{2}\\end{bmatrix}`} />
          <Eq tex={`[D]=\\dfrac{${n(el.mat.E)}}{1-${n(el.mat.nu)}^2}\\begin{bmatrix}1&${n(el.mat.nu)}&0\\\\${n(el.mat.nu)}&1&0\\\\0&0&${n((1 - el.mat.nu) / 2)}\\end{bmatrix}=\\dfrac{${n(el.mat.E)}}{${n(1 - el.mat.nu ** 2)}}\\begin{bmatrix}1&${n(el.mat.nu)}&0\\\\${n(el.mat.nu)}&1&0\\\\0&0&${n((1 - el.mat.nu) / 2)}\\end{bmatrix}`} />
          <Say>Plane stress: a thin plate with free faces, σz = 0.</Say>
        </> : <>
          <Eq tex={`[D]=\\dfrac{E}{(1+\\nu)(1-2\\nu)}\\begin{bmatrix}1-\\nu&\\nu&0\\\\\\nu&1-\\nu&0\\\\0&0&\\frac{1-2\\nu}{2}\\end{bmatrix}`} />
          <Eq tex={`[D]=\\dfrac{${n(el.mat.E)}}{(${n(1 + el.mat.nu)})(${n(1 - 2 * el.mat.nu)})}\\begin{bmatrix}${n(1 - el.mat.nu)}&${n(el.mat.nu)}&0\\\\${n(el.mat.nu)}&${n(1 - el.mat.nu)}&0\\\\0&0&${n((1 - 2 * el.mat.nu) / 2)}\\end{bmatrix}`} />
          <Say>Plane strain: a long prism restrained along z, εz = 0 (so σz = ν(σx + σy) ≠ 0). The factor 1/(1−2ν) grows without bound as ν → 0.5 (nearly incompressible material), which makes the equations ill-conditioned. Plane strain is normally taken with unit thickness t = 1.</Say>
        </>}
        <MatrixView M={el.D.D} rowLabels={[{ tex: '\\sigma_x', text: 'σx' }, { tex: '\\sigma_y', text: 'σy' }, { tex: '\\tau_{xy}', text: 'τxy' }]} colLabels={[{ tex: '\\varepsilon_x', text: 'εx' }, { tex: '\\varepsilon_y', text: 'εy' }, { tex: '\\gamma_{xy}', text: 'γxy' }]} denom={ps ? 1 - el.mat.nu ** 2 : undefined} caption={`[D] in ${u.stress}`} />
        {el.mat.nu > 0.45 && !ps && <div className="banner warn">ν = {el.mat.nu} is close to 0.5: expect an ill-conditioned (very stiff) result in plane strain.</div>}
      </Sub>

      <Sub n={7} title="Element stiffness [k] = t A [B]ᵀ [D] [B]">
        <Say>As in Logan Eqs. 6.5.9 – 6.5.12: first the product [B]ᵀ[D] (6 × 3), then [k] = t·A·([B]ᵀ[D])·[B]. Here t = {t(el.t)}, A = {t(s.A)}{!ps && el.t === 1 ? ' (t = 1: unit thickness for plane strain)' : ''}.</Say>
        <MatrixView M={el.BtD} rowLabels={dofL} colLabels={[{ tex: '\\varepsilon_x', text: 'εx' }, { tex: '\\varepsilon_y', text: 'εy' }, { tex: '\\gamma_{xy}', text: 'γxy' }]} caption="[B]ᵀ[D] (6 × 3)" />
        <Eq tex={`[k]=(${n(el.t)})(${n(s.A)})\\,[B]^T[D]\\,[B]`} />
        <MatrixView M={el.k} rowLabels={dofL} colLabels={dofL} denom={ps ? 1 - el.mat.nu ** 2 : undefined} caption={`[k] of element ${el.e} (${u.force}/${u.length}); rows and columns are this element’s DOFs in the order ${idLabel(el.ids)}.`} />
        <Say>[k] is symmetric with a positive diagonal, and it has exactly three zero-energy modes (two rigid translations and one rigid rotation), so its rank is 3. {d.factor ? '' : 'Turn on “Factor out” in the header to see [k] as a scalar times a small integer matrix, like the textbook.'}</Say>
      </Sub>
    </div>
  );
}
