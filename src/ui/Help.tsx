import guide from '../../USER_GUIDE.md?raw';
import { Markdown } from './markdown';
import { Tex } from './Tex';

export function Help() { return <div className="modal-body"><Markdown text={guide} /></div>; }

export function Conventions() {
  return (
    <div className="modal-body md">
      <h2>Conventions</h2>
      <ul>
        <li><b>Axes.</b> Right-handed global x (right), y (up). Angles are positive counterclockwise.</li>
        <li><b>DOFs.</b> Two translations per node. Node <i>n</i> owns DOF <b>2n − 1</b> (u<sub>n</sub>, x direction) and <b>2n</b> (v<sub>n</sub>, y direction).</li>
        <li><b>Element node order.</b> (i, j, m) <b>counterclockwise</b>, as in Logan. If you type them clockwise the tool swaps j and m and tells you.</li>
        <li><b>Element DOF order.</b> u<sub>i</sub> v<sub>i</sub> u<sub>j</sub> v<sub>j</sub> u<sub>m</sub> v<sub>m</sub>; the element’s <i>ID array</i> lists the matching global DOF numbers.</li>
        <li><b>Signs.</b> Tension positive. Edge load pn is positive outward (tension); pressure is negative pn.</li>
        <li><b>Units.</b> You choose a label (lb–in, kip–in, N–mm, kN–m). Nothing is converted: you must enter consistent numbers.</li>
        <li><b>Plane strain.</b> Analysed per unit thickness (t = 1 by default).</li>
      </ul>
      <p>Shape functions: <Tex tex={'N_i=\\dfrac{\\alpha_i+\\beta_ix+\\gamma_iy}{2A}'} /></p>
      <table className="grid"><thead><tr><th>DOF numbering for a 4-node model</th><th>u<sub>n</sub></th><th>v<sub>n</sub></th></tr></thead>
        <tbody>{[1, 2, 3, 4].map(n => <tr key={n}><td>node {n}</td><td>{2 * n - 1}</td><td>{2 * n}</td></tr>)}</tbody></table>
    </div>
  );
}
