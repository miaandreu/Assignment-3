import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analyze } from './fem/analyze';
import { EXAMPLES, exampleById } from './examples/examples';
import { modelFromHash, modelToHash, modelToJSON, parseModel } from './model/serialize';
import { emptyModel, type Model } from './model/types';
import { Editor } from './ui/Editor';
import { Conventions, Help } from './ui/Help';
import { Inspector } from './ui/Inspector';
import { MeshView, type EditMode, type ViewOpts } from './ui/MeshView';
import { STAGES } from './ui/Stages';
import { DisplayCtx } from './ui/Tex';
import type { NumFmt } from './ui/format';

const LS_KEY = 'fem-cst-tool/model/v1';
const LS_THEME = 'fem-cst-tool/theme';

const QS = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);

function initialModel(): { model: Model; note?: string } {
  try {
    const ex = QS.get('ex'); // convenience for demos/links: ?ex=B&step=7
    if (ex && EXAMPLES.some(x => x.id === ex)) return { model: exampleById(ex).build() };
    const h = modelFromHash(location.hash);
    if (h) return h.ok ? { model: h.model } : { model: exampleById('A').build(), note: `Shared link could not be opened: ${h.error}` };
    const s = localStorage.getItem(LS_KEY);
    if (s) { const r = parseModel(s); if (r.ok) return { model: r.model }; }
  } catch { /* ignore */ }
  return { model: exampleById('A').build() };
}

export function App() {
  const init = useRef(initialModel()).current;
  const [model, setModel] = useState<Model>(init.model);
  const [flash, setFlash] = useState<string | undefined>(init.note);
  const [stage, setStage] = useState(() => Math.max(0, Math.min(10, (parseInt(QS.get('step') ?? '1', 10) || 1) - 1)));
  const [selE, setSelE] = useState(() => parseInt(QS.get('el') ?? '1', 10) || 1);
  const [selNode, setSelNode] = useState<number | null>(null);
  const [rightTab, setRightTab] = useState<'steps' | 'inspector'>('steps');
  const [modal, setModal] = useState<null | 'help' | 'conv'>(null);
  const [mode, setMode] = useState<EditMode>('select');
  const [snap, setSnap] = useState(0);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem(LS_THEME) as 'light' | 'dark') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const [fmt, setFmt] = useState<NumFmt>({ mode: 'sig', digits: 4 });
  const [factor, setFactor] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [opts, setOpts] = useState<ViewOpts>(() => ({ labels: true, dofs: false, loads: true, deformed: QS.get('step') === '11', contour: QS.get('step') === '11' ? 'vm' : 'none', smooth: false, scaleMul: 1 }));
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem(LS_THEME, theme); }, [theme]);
  useEffect(() => { const t = setTimeout(() => { try { localStorage.setItem(LS_KEY, modelToJSON(model, false)); } catch { /* storage full */ } }, 400); return () => clearTimeout(t); }, [model]);

  const a = useMemo(() => analyze(model), [model]);
  useEffect(() => { if (selE > model.elements.length) setSelE(Math.max(1, model.elements.length)); }, [model.elements.length, selE]);

  const upd = useCallback((f: (m: Model) => Model) => setModel(m => f(m)), []);
  const load = (m: Model) => { setModel(m); setSelE(1); setSelNode(null); setMode('select'); setOpts(o => ({ ...o, deformed: false, contour: 'none', scaleMul: 1 })); history.replaceState(null, '', location.pathname); };

  const go = useCallback((s: number) => {
    const n = Math.max(0, Math.min(STAGES.length - 1, s));
    setStage(n); setRightTab('steps');
    if (n === 10) setOpts(o => ({ ...o, deformed: true, contour: o.contour === 'none' ? 'vm' : o.contour }));
  }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || e.altKey || e.ctrlKey || e.metaKey || modal) return;
      if (e.key === 'ArrowRight') { go(stage + 1); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { go(stage - 1); e.preventDefault(); }
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [stage, go, modal]);

  const exportJSON = () => {
    const blob = new Blob([modelToJSON(model)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const el = document.createElement('a');
    el.href = url; el.download = `${model.name.replace(/[^\w.-]+/g, '_') || 'model'}.json`; el.click(); URL.revokeObjectURL(url);
  };
  const share = async () => {
    const h = modelToHash(model);
    if (!h) { setFlash('This model is too large for a link. Use Export JSON instead.'); return; }
    history.replaceState(null, '', h);
    try { await navigator.clipboard.writeText(location.href); setFlash('Link copied to the clipboard.'); } catch { setFlash('Link is now in the address bar: copy it from there.'); }
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const r = parseModel(await f.text());
    if (r.ok) { load(r.model); setFlash(`Imported “${r.model.name}”.`); } else setFlash(`Could not import: ${r.error}`);
  };

  const S = STAGES[stage];
  const errors = a.issues.filter(i => i.severity === 'error').length, warns = a.issues.filter(i => i.severity === 'warning').length;
  const disp = useMemo(() => ({ fmt, factor, zoom }), [fmt, factor, zoom]);

  return (
    <DisplayCtx.Provider value={disp}>
      <div className="app">
        <header className="top">
          <h1>CST FEM Learning Tool</h1>
          <span className={'badge ' + model.analysis}>{model.analysis === 'planeStress' ? 'Plane stress' : 'Plane strain'}</span>
          <select aria-label="Examples" value="" onChange={e => { if (e.target.value) { load(exampleById(e.target.value).build()); setStage(0); } }}>
            <option value="">Examples…</option>{EXAMPLES.map(x => <option key={x.id} value={x.id} title={x.blurb}>{x.title}</option>)}</select>
          <button onClick={() => { load({ ...emptyModel() }); setStage(0); }}>New</button>
          <button onClick={exportJSON}>Export JSON</button>
          <button onClick={() => fileRef.current?.click()}>Import JSON</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
          <button onClick={share}>Share link</button>
          <span className="spacer" />
          <label title="significant figures">digits <input type="number" min={2} max={10} value={fmt.digits} onChange={e => setFmt({ ...fmt, digits: Math.max(2, Math.min(10, +e.target.value || 4)) })} style={{ width: 46 }} /></label>
          <label><input type="checkbox" checked={fmt.mode === 'sci'} onChange={e => setFmt({ ...fmt, mode: e.target.checked ? 'sci' : 'sig' })} /> sci</label>
          <label title="show matrices as scalar × integer matrix, like the textbook"><input type="checkbox" checked={factor} onChange={e => setFactor(e.target.checked)} /> factor out</label>
          <label title="matrix size">size <input type="range" min={0.7} max={1.4} step={0.1} value={zoom} onChange={e => setZoom(+e.target.value)} style={{ width: 60 }} /></label>
          <button onClick={() => setModal('conv')}>Conventions</button>
          <button onClick={() => setModal('help')}>Help</button>
          <button onClick={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))} aria-label="toggle dark mode">{theme === 'dark' ? '☀' : '☾'}</button>
        </header>
        {flash && <div className="banner info flash" role="status">{flash} <button className="link" onClick={() => setFlash(undefined)}>dismiss</button></div>}
        <main className="cols">
          <aside className="left" aria-label="Model editor">
            <Editor model={model} upd={upd} setModel={setModel} issues={a.issues} mode={mode} setMode={setMode} snap={snap} setSnap={setSnap} selE={selE} setSelE={setSelE} />
            <div className="status">{errors > 0 ? <span className="err">{errors} error{errors > 1 ? 's' : ''}</span> : <span className="ok">no errors</span>}{warns > 0 && <span className="warn"> · {warns} warning{warns > 1 ? 's' : ''}</span>} (details in step 1)</div>
          </aside>
          <section className="center">
            <MeshView a={a} opts={opts} setOpts={setOpts} selE={model.elements.length ? selE : null} setSelE={e => { setSelE(e); }} selNode={selNode} setSelNode={setSelNode}
              mode={mode} snap={snap}
              onAddNode={(x, y) => upd(m => ({ ...m, nodes: [...m.nodes, { x, y }] }))}
              onAddElement={n => upd(m => ({ ...m, elements: [...m.elements, { nodes: n, mat: 0 }] }))} />
          </section>
          <section className="right" aria-label="Step-by-step solution">
            <nav className="stagebar" aria-label="Solution stages">
              {STAGES.map((s, i) => <button key={i} className={i === stage && rightTab === 'steps' ? 'active' : ''} onClick={() => go(i)} title={s.title} aria-current={i === stage ? 'step' : undefined}>{i + 1}. {s.short}</button>)}
              <button className={rightTab === 'inspector' ? 'active' : ''} onClick={() => setRightTab('inspector')}>🔍 Element inspector</button>
            </nav>
            <div className="stagebody">
              {rightTab === 'steps' ? <>
                <h2>Step {stage + 1} of {STAGES.length}: {S.title}</h2>
                <S.C a={a} selE={Math.max(1, Math.min(selE, model.elements.length || 1))} setSelE={setSelE} goto={go} />
                <div className="navrow"><button onClick={() => go(stage - 1)} disabled={stage === 0}>◀ Back</button> <span className="muted">← → keys also work</span> <button className="primary" onClick={() => go(stage + 1)} disabled={stage === STAGES.length - 1}>Next ▶</button></div>
              </> : <>
                <h2>Element inspector</h2>
                <Inspector a={a} e={Math.max(1, Math.min(selE, model.elements.length || 1))} />
              </>}
            </div>
          </section>
        </main>
        {modal && <div className="modal" role="dialog" aria-modal="true" onClick={() => setModal(null)}><div className="modal-card" onClick={e => e.stopPropagation()}>
          <button className="close" onClick={() => setModal(null)} aria-label="close">✕</button>{modal === 'help' ? <Help /> : <Conventions />}</div></div>}
      </div>
    </DisplayCtx.Provider>
  );
}
