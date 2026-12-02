import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Analysis } from '../fem/analyze';
import { nodalAverage, quantityByKey, viridis, type QKey } from '../fem/quantities';
import { UNIT_INFO } from '../model/types';
import { fmtNum, DEFAULT_FMT } from './format';

export interface ViewOpts {
  labels: boolean; dofs: boolean; loads: boolean; deformed: boolean; contour: QKey | 'none'; smooth: boolean; scaleMul: number;
}
export type EditMode = 'select' | 'addNode' | 'addElement';
interface Props {
  a: Analysis;
  opts: ViewOpts;
  setOpts: (o: ViewOpts) => void;
  selE: number | null;
  setSelE: (e: number) => void;
  selNode: number | null;
  setSelNode: (n: number | null) => void;
  mode: EditMode;
  snap: number; // 0 = off
  onAddNode: (x: number, y: number) => void;
  onAddElement: (n: [number, number, number]) => void;
}

const pt = (x: number, y: number): [number, number] => [x, -y];

export function MeshView(p: Props) {
  const { a, opts } = p;
  const m = a.model;
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 700, h: 520 });
  const [view, setView] = useState<{ cx: number; cy: number; z: number } | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; text: ReactNode } | null>(null);
  const [picks, setPicks] = useState<number[]>([]);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || 700, h: Math.max(320, el.clientHeight || 520) }));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  useEffect(() => { if (p.mode !== 'addElement') setPicks([]); }, [p.mode]);

  const solved = a.solved;
  const dmax = solved ? Math.max(1e-300, ...Array.from(a.d, Math.abs)) : 0;
  const bb = useMemo(() => {
    if (!m.nodes.length) return { x0: 0, y0: 0, x1: 10, y1: 10 };
    const xs = m.nodes.map(n => n.x), ys = m.nodes.map(n => n.y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }, [m.nodes]);
  const span = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0, 1e-9);
  const autoScale = solved && dmax > 0 ? (0.08 * span) / dmax : 1;
  const scale = autoScale * opts.scaleMul;
  const fit = useMemo(() => {
    const pad = 0.18 * span;
    const w = bb.x1 - bb.x0 + 2 * pad, h = bb.y1 - bb.y0 + 2 * pad;
    const z0 = Math.min(size.w / w, size.h / h);
    return { cx: (bb.x0 + bb.x1) / 2, cy: -((bb.y0 + bb.y1) / 2), z: z0 };
  }, [bb, span, size]);
  const v = view ?? fit;
  const vw = size.w / v.z, vh = size.h / v.z;
  const vb = `${v.cx - vw / 2} ${v.cy - vh / 2} ${vw} ${vh}`;
  const ppx = 1 / v.z; // world units per screen pixel

  const toWorld = (clientX: number, clientY: number) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: v.cx - vw / 2 + ((clientX - r.left) / r.width) * vw, y: -(v.cy - vh / 2 + ((clientY - r.top) / r.height) * vh) };
  };
  const onWheel = (e: React.WheelEvent) => {
    const f = Math.exp(-e.deltaY * 0.0015);
    const w0 = toWorld(e.clientX, e.clientY);
    const z = Math.min(1e6, Math.max(1e-6, v.z * f));
    const nvw = size.w / z, nvh = size.h / z;
    const r = wrap.current!.getBoundingClientRect();
    setView({ z, cx: w0.x - (((e.clientX - r.left) / r.width) - 0.5) * nvw, cy: -w0.y - (((e.clientY - r.top) / r.height) - 0.5) * nvh });
  };

  const disp = (n: number): [number, number] => (opts.deformed && solved ? [m.nodes[n - 1].x + scale * a.d[2 * (n - 1)], m.nodes[n - 1].y + scale * a.d[2 * n - 1]] : [m.nodes[n - 1].x, m.nodes[n - 1].y]);

  // contour data
  const q = opts.contour !== 'none' && solved ? quantityByKey(opts.contour) : null;
  const vals = useMemo(() => (q ? a.results.map(r => q.elem(r, a)) : []), [q, a]);
  const avg = useMemo(() => (q && opts.smooth ? nodalAverage(a, q) : null), [q, opts.smooth, a]);
  const [vmin, vmax] = useMemo(() => {
    const src = avg ? Array.from(avg) : vals;
    if (!src.length) return [0, 1];
    let lo = Infinity, hi = -Infinity; for (const x of src) { if (x < lo) lo = x; if (x > hi) hi = x; }
    return [lo, hi === lo ? lo + 1 : hi];
  }, [vals, avg]);
  const col = (x: number) => viridis((x - vmin) / (vmax - vmin));
  const sub = a.elements.length <= 150 ? 6 : a.elements.length <= 600 ? 3 : 2;

  const elementPolys = useMemo(() => a.elements.map((el, i) => {
    const P = el.nodes.map(n => disp(n));
    const pts = P.map(([x, y]) => pt(x, y).join(',')).join(' ');
    return { el, P, pts, i };
  }), [a, opts.deformed, scale, solved]); // eslint-disable-line react-hooks/exhaustive-deps

  const smoothPolys = useMemo(() => {
    if (!avg) return null;
    const out: { pts: string; fill: string }[] = [];
    for (const { el, P } of elementPolys) {
      const nv = el.nodes.map(n => avg[n - 1]);
      const at = (u: number, w: number): [number, number, number] => { const l = 1 - u - w; return [P[0][0] * l + P[1][0] * u + P[2][0] * w, P[0][1] * l + P[1][1] * u + P[2][1] * w, nv[0] * l + nv[1] * u + nv[2] * w]; };
      const poly = (...c: [number, number][]) => { const ps = c.map(([u, w]) => at(u, w)); out.push({ pts: ps.map(s => pt(s[0], s[1]).join(',')).join(' '), fill: col((ps[0][2] + ps[1][2] + ps[2][2]) / 3) }); };
      for (let i = 0; i < sub; i++) for (let j = 0; j < sub - i; j++) {
        poly([i / sub, j / sub], [(i + 1) / sub, j / sub], [i / sub, (j + 1) / sub]);
        if (i + j < sub - 1) poly([(i + 1) / sub, j / sub], [(i + 1) / sub, (j + 1) / sub], [i / sub, (j + 1) / sub]);
      }
    }
    return out;
  }, [avg, elementPolys, vmin, vmax, sub]); // eslint-disable-line react-hooks/exhaustive-deps

  const nodeAt = (cx: number, cy: number) => {
    const w = toWorld(cx, cy); let best = -1, bd = 14 * ppx;
    m.nodes.forEach((n, i) => { const d = Math.hypot(n.x - w.x, n.y - w.y); if (d < bd) { bd = d; best = i + 1; } });
    return { node: best, w };
  };
  const onClick = (e: React.MouseEvent) => {
    if (drag.current?.moved) return;
    if (p.mode === 'addNode') {
      const w = toWorld(e.clientX, e.clientY);
      const s = p.snap;
      p.onAddNode(s ? Math.round(w.x / s) * s : +w.x.toPrecision(5), s ? Math.round(w.y / s) * s : +w.y.toPrecision(5));
    } else if (p.mode === 'addElement') {
      const { node } = nodeAt(e.clientX, e.clientY);
      if (node < 0 || picks.includes(node)) return;
      const next = [...picks, node];
      if (next.length === 3) { p.onAddElement(next as [number, number, number]); setPicks([]); } else setPicks(next);
    }
  };

  const fs = 11 * ppx;
  const arrow = (x1: number, y1: number, x2: number, y2: number, color: string, w = 1.6) => {
    const [a1, b1] = pt(x1, y1), [a2, b2] = pt(x2, y2);
    const ang = Math.atan2(b2 - b1, a2 - a1), h = 6 * ppx;
    return <g stroke={color} fill={color} strokeWidth={w * ppx}>
      <line x1={a1} y1={b1} x2={a2} y2={b2} />
      <polygon points={`${a2},${b2} ${a2 - h * Math.cos(ang - 0.4)},${b2 - h * Math.sin(ang - 0.4)} ${a2 - h * Math.cos(ang + 0.4)},${b2 - h * Math.sin(ang + 0.4)}`} stroke="none" />
    </g>;
  };

  const maxLoad = Math.max(1e-300, ...a.F.length ? Array.from(a.F, Math.abs) : [1]);
  const L = 36 * ppx;
  const u = UNIT_INFO[m.units];
  const showTipFor = (x: number, y: number, text: ReactNode) => { const r = wrap.current!.getBoundingClientRect(); setTip({ x: x - r.left + 12, y: y - r.top + 12, text }); };
  const showNodeLabels = opts.labels && m.nodes.length <= 200;
  const showElLabels = opts.labels && a.elements.length <= 70;
  const showDofs = opts.dofs && m.nodes.length <= 60;

  return (
    <div className="meshwrap">
      <div className="meshbar">
        <label>Colour by <select value={opts.contour} onChange={e => p.setOpts({ ...opts, contour: e.target.value as QKey | 'none' })}>
          <option value="none">(none)</option>{['sx', 'sy', 'txy', 's1', 's2', 'vm', 'ex', 'ey', 'gxy', 'umag'].map(k => <option key={k} value={k}>{quantityByKey(k as QKey).label}</option>)}</select></label>
        <label><input type="checkbox" checked={opts.smooth} onChange={e => p.setOpts({ ...opts, smooth: e.target.checked })} /> smoothed (nodal average)</label>
        <label><input type="checkbox" checked={opts.deformed} onChange={e => p.setOpts({ ...opts, deformed: e.target.checked })} disabled={!solved} /> deformed</label>
        <label>scale ×<input type="range" min={-2} max={2} step={0.05} value={Math.log10(opts.scaleMul)} onChange={e => p.setOpts({ ...opts, scaleMul: Math.pow(10, +e.target.value) })} disabled={!solved} aria-label="deformation scale" /></label>
        <label><input type="checkbox" checked={opts.labels} onChange={e => p.setOpts({ ...opts, labels: e.target.checked })} /> labels</label>
        <label><input type="checkbox" checked={opts.dofs} onChange={e => p.setOpts({ ...opts, dofs: e.target.checked })} /> DOFs</label>
        <label><input type="checkbox" checked={opts.loads} onChange={e => p.setOpts({ ...opts, loads: e.target.checked })} /> loads</label>
        <button onClick={() => setView(null)}>Fit</button>
      </div>
      <div className="meshsvg" ref={wrap} onWheel={onWheel}
        onMouseDown={e => { drag.current = { x: e.clientX, y: e.clientY, moved: false }; }}
        onMouseMove={e => {
          const d = drag.current;
          if (d && e.buttons === 1 && p.mode === 'select') {
            const dx = e.clientX - d.x, dy = e.clientY - d.y;
            if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
            if (d.moved) { setView({ ...v, cx: v.cx - dx / v.z, cy: v.cy - dy / v.z }); d.x = e.clientX; d.y = e.clientY; setTip(null); }
          }
        }}
        onMouseUp={() => setTimeout(() => (drag.current = null), 0)}
        onMouseLeave={() => setTip(null)}
        style={{ cursor: p.mode === 'select' ? 'grab' : 'crosshair' }}>
        <svg width="100%" height="100%" viewBox={vb} onClick={onClick} role="img" aria-label="Finite element mesh">
          {/* contour fills */}
          {q && !smoothPolys && elementPolys.map(({ pts, i }) => <polygon key={'c' + i} points={pts} fill={col(vals[i])} stroke="none" />)}
          {q && smoothPolys && smoothPolys.map((s, i) => <polygon key={'s' + i} points={s.pts} fill={s.fill} stroke={s.fill} strokeWidth={0.5 * ppx} />)}
          {/* original mesh */}
          {elementPolys.length > 0 && a.elements.map((el, i) => {
            const P = el.nodes.map(n => pt(m.nodes[n - 1].x, m.nodes[n - 1].y).join(',')).join(' ');
            const showOrig = !opts.deformed || !solved;
            const sel = p.selE === el.e;
            return <polygon key={'o' + i} points={P} fill={q || !showOrig ? 'none' : 'var(--mesh-fill)'} stroke={sel ? 'var(--accent)' : 'var(--line)'} strokeWidth={(sel ? 2.4 : 1) * ppx} strokeDasharray={opts.deformed && solved ? `${5 * ppx} ${4 * ppx}` : undefined} opacity={opts.deformed && solved ? 0.6 : 1}
              onMouseEnter={ev => { showTipFor(ev.clientX, ev.clientY, elemTip(a, el.e)); }}
              onMouseMove={ev => showTipFor(ev.clientX, ev.clientY, elemTip(a, el.e))}
              onMouseLeave={() => setTip(null)}
              onClick={ev => { if (p.mode === 'select' && !drag.current?.moved) { p.setSelE(el.e); ev.stopPropagation(); } }}
              style={{ cursor: p.mode === 'select' ? 'pointer' : undefined }} />;
          })}
          {/* hit areas for hover on solved colour fills (when q) */}
          {/* deformed mesh */}
          {opts.deformed && solved && elementPolys.map(({ pts, el }) => <polygon key={'d' + el.e} points={pts} fill="none" stroke="var(--deformed)" strokeWidth={(p.selE === el.e ? 2.4 : 1.4) * ppx} pointerEvents="none" />)}
          {/* supports */}
          {m.supports.map((s, k) => {
            if (!m.nodes[s.node - 1]) return null;
            const [x, y] = pt(...(disp(s.node)));
            const r = 9 * ppx;
            return <g key={'s' + k} stroke="var(--support)" fill="none" strokeWidth={1.6 * ppx} pointerEvents="none">
              {s.ux && s.uy ? <polygon points={`${x},${y} ${x - r},${y + 1.6 * r} ${x + r},${y + 1.6 * r}`} fill="var(--support-fill)" /> :
                s.ux ? <><circle cx={x - r} cy={y} r={r * 0.7} /><line x1={x - 2 * r} y1={y - r} x2={x - 2 * r} y2={y + r} /></> :
                  <><circle cx={x} cy={y + r} r={r * 0.7} /><line x1={x - r} y1={y + 2 * r} x2={x + r} y2={y + 2 * r} /></>}
            </g>;
          })}
          {/* loads */}
          {opts.loads && <>
            {a.nodalLoadTotals.length > 0 && m.nodalLoads.map((l, k) => {
              if (!m.nodes[l.node - 1]) return null;
              const [px, py] = disp(l.node); const mag = Math.hypot(l.fx, l.fy);
              if (mag === 0) return null;
              const len = Math.max(0.35, Math.min(1, mag / maxLoad)) * L;
              return <g key={'n' + k}>{arrow(px, py, px + (l.fx / mag) * len, py + (l.fy / mag) * len, 'var(--load)', 2.2)}</g>;
            })}
            {a.edgeLoads.map(l => {
              const A = disp(l.n1), B = disp(l.n2);
              const k = 6; const out = [];
              for (let i = 0; i <= k; i++) {
                const t = i / k, x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t;
                const px = l.p1[0] + (l.p2[0] - l.p1[0]) * t, py = l.p1[1] + (l.p2[1] - l.p1[1]) * t, mag = Math.hypot(px, py);
                const mx = Math.max(Math.hypot(l.p1[0], l.p1[1]), Math.hypot(l.p2[0], l.p2[1]), 1e-300);
                if (mag === 0) continue;
                const len = Math.max(0.2, mag / mx) * L * 0.8;
                out.push(<g key={i}>{arrow(x, y, x + (px / mag) * len, y + (py / mag) * len, 'var(--load)', 1.2)}</g>);
              }
              return <g key={'e' + l.index}>{out}</g>;
            })}
            {a.bodyLoads.length > 0 && <text x={(bb.x0 + bb.x1) / 2} y={-bb.y1 - 0.1 * span} fontSize={fs * 1.1} textAnchor="middle" fill="var(--load)">body force ({m.bodyForce.xb}, {m.bodyForce.yb}) {u.body}</text>}
          </>}
          {/* nodes */}
          {m.nodes.map((_n, i) => {
            const [x, y] = pt(...disp(i + 1));
            const sel = p.selNode === i + 1 || picks.includes(i + 1);
            return <g key={'n' + i}>
              <circle cx={x} cy={y} r={(sel ? 5 : 3.2) * ppx} fill={sel ? 'var(--accent)' : 'var(--fg)'}
                onMouseEnter={ev => showTipFor(ev.clientX, ev.clientY, nodeTip(a, i + 1))} onMouseMove={ev => showTipFor(ev.clientX, ev.clientY, nodeTip(a, i + 1))} onMouseLeave={() => setTip(null)}
                onClick={ev => { if (p.mode === 'select') { p.setSelNode(i + 1); ev.stopPropagation(); } }} />
              {showNodeLabels && <text x={x + 6 * ppx} y={y - 6 * ppx} fontSize={fs} fill="var(--fg)" pointerEvents="none">{i + 1}</text>}
              {showDofs && <g pointerEvents="none" fontSize={fs * 0.85} fill="var(--muted)">
                <line x1={x} y1={y} x2={x + 22 * ppx} y2={y} stroke="var(--muted)" strokeWidth={ppx} /><text x={x + 24 * ppx} y={y + 3 * ppx}>{2 * i + 1}</text>
                <line x1={x} y1={y} x2={x} y2={y - 22 * ppx} stroke="var(--muted)" strokeWidth={ppx} /><text x={x - 4 * ppx} y={y - 25 * ppx}>{2 * i + 2}</text></g>}
            </g>;
          })}
          {showElLabels && elementPolys.map(({ el, P }) => {
            const cx = (P[0][0] + P[1][0] + P[2][0]) / 3, cy = (P[0][1] + P[1][1] + P[2][1]) / 3;
            const [x, y] = pt(cx, cy);
            return <text key={'l' + el.e} x={x} y={y} fontSize={fs} textAnchor="middle" fill="var(--accent)" fontStyle="italic" pointerEvents="none">E{el.e}</text>;
          })}
        </svg>
        {tip && <div className="tip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
        {m.nodes.length === 0 && <div className="empty">No nodes yet. Use “Add node” in the editor’s Mesh tab and click here, or load an example from the Examples menu.</div>}
      </div>
      <div className="meshfoot">
        {solved && opts.deformed && <span>Deformed shape magnified <b>{fmtNum(scale, DEFAULT_FMT)}×</b> (auto {fmtNum(autoScale, DEFAULT_FMT)} × slider {fmtNum(opts.scaleMul, DEFAULT_FMT)}); dashed = original.</span>}
        {q && <span className="legend"><span>{quantityByKey(opts.contour as QKey).label} ({q.unit(a)}){opts.smooth ? ', nodal average' : ', per element'}:</span>
          <b>{fmtNum(vmin, DEFAULT_FMT)}</b><span className="bar" style={{ background: `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map(t => viridis(t)).join(',')})` }} /><b>{fmtNum(vmax, DEFAULT_FMT)}</b></span>}
        {p.mode === 'addElement' && <span> Click three nodes in counterclockwise order (picked: {picks.join(', ') || 'none'}).</span>}
        {p.mode === 'addNode' && <span> Click on the canvas to add a node{p.snap ? ` (snapping to a grid of ${p.snap})` : ''}.</span>}
      </div>
    </div>
  );
}

function elemTip(a: Analysis, e: number): ReactNode {
  const el = a.elements[e - 1]; if (!el) return null;
  const r = a.results[e - 1]; const f = (v: number) => fmtNum(v, DEFAULT_FMT);
  const u = UNIT_INFO[a.model.units];
  return <div><b>Element {e}</b> (nodes {el.nodes.join(', ')}), A = {f(el.shape.A)}{r && <><br />σx {f(r.sx)}, σy {f(r.sy)}, τxy {f(r.txy)} {u.stress}<br />σ1 {f(r.pr.s1)}, σ2 {f(r.pr.s2)}, σvm {f(r.vm)}<br />εx {f(r.eps.ex)}, εy {f(r.eps.ey)}, γxy {f(r.eps.gxy)}</>}</div>;
}
function nodeTip(a: Analysis, n: number): ReactNode {
  const p = a.model.nodes[n - 1]; const f = (v: number) => fmtNum(v, DEFAULT_FMT);
  return <div><b>Node {n}</b> at ({f(p.x)}, {f(p.y)}){a.solved && <><br />u = {f(a.d[2 * (n - 1)])}, v = {f(a.d[2 * n - 1])} {UNIT_INFO[a.model.units].length}</>}<br />DOFs {2 * n - 1}, {2 * n}</div>;
}
