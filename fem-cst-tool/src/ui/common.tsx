import type { ReactNode } from 'react';
import type { Analysis } from '../fem/analyze';
import { UNIT_INFO } from '../model/types';
import { Tex } from './Tex';

export interface StageProps {
  a: Analysis;
  /** currently selected element (1-based) */
  selE: number;
  setSelE: (e: number) => void;
  goto: (stage: number) => void;
}

export function Why({ children }: { children: ReactNode }) {
  return <details className="why" open><summary>Why this step?</summary><div>{children}</div></details>;
}
export function Say({ children }: { children: ReactNode }) { return <p className="say">{children}</p>; }
export function Sub({ n, title, children }: { n?: number | string; title: string; children: ReactNode }) {
  return <section className="sub"><h4>{n !== undefined && <span className="subn">{n}</span>} {title}</h4>{children}</section>;
}
export function Eq({ tex }: { tex: string }) { return <Tex tex={tex} block />; }

export function ElementPicker({ a, selE, setSelE }: Pick<StageProps, 'a' | 'selE' | 'setSelE'>) {
  const n = a.elements.length;
  return (
    <div className="picker">
      <label>Element:{' '}
        <button onClick={() => setSelE(Math.max(1, selE - 1))} disabled={selE <= 1} aria-label="previous element">◀</button>{' '}
        {n <= 200 ? (
          <select value={selE} onChange={e => setSelE(+e.target.value)}>
            {a.elements.map(el => <option key={el.e} value={el.e}>{el.e}: nodes {el.nodes.join(', ')}</option>)}
          </select>
        ) : <input type="number" min={1} max={n} value={selE} onChange={e => setSelE(Math.min(n, Math.max(1, +e.target.value || 1)))} style={{ width: 80 }} />}{' '}
        <button onClick={() => setSelE(Math.min(n, selE + 1))} disabled={selE >= n} aria-label="next element">▶</button>
        <span className="muted"> of {n} (you can also click a triangle in the mesh view)</span>
      </label>
    </div>
  );
}

export function UnitsNote({ a }: { a: Analysis }) {
  const u = UNIT_INFO[a.model.units];
  return <span className="muted">Units: force {u.force}, length {u.length}, stress {u.stress}.</span>;
}

/** Standard banner when a stage cannot show results because the model failed. */
export function NotSolved({ a }: { a: Analysis }) {
  if (!a.valid) return <div className="banner err" role="alert"><b>Fix the input first.</b> The analysis cannot run until the errors listed under “1. Model” are resolved.</div>;
  return <div className="banner err" role="alert"><b>The model cannot be solved yet.</b> {a.failure}</div>;
}

export const idLabel = (ids: number[]) => ids.map(d => `${d % 2 === 0 ? 'u' : 'v'}${Math.floor(d / 2) + 1}`).join(' ');
export const dofWord = (d: number) => `${d % 2 === 0 ? 'u' : 'v'}${Math.floor(d / 2) + 1}`;
export const fmtInt = (v: number) => String(v);
