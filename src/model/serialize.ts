import { emptyModel, type Model } from './types';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Deterministic JSON (fixed key order) so identical models always serialize to identical bytes. */
export function modelToJSON(m: Model, pretty = true): string {
  const o = {
    format: 'fem-cst-tool/1',
    name: m.name, analysis: m.analysis, units: m.units, t: m.t,
    materials: m.materials.map(x => ({ name: x.name, E: x.E, nu: x.nu })),
    nodes: m.nodes.map(n => [n.x, n.y]),
    elements: m.elements.map(e => (e.t === undefined ? { nodes: [...e.nodes], mat: e.mat } : { nodes: [...e.nodes], mat: e.mat, t: e.t })),
    supports: m.supports.map(s => {
      const r: Record<string, unknown> = { node: s.node, ux: s.ux, uy: s.uy };
      if (s.dx) r.dx = s.dx;
      if (s.dy) r.dy = s.dy;
      return r;
    }),
    nodalLoads: m.nodalLoads.map(l => ({ node: l.node, fx: l.fx, fy: l.fy })),
    edgeLoads: m.edgeLoads.map(l => ({ n1: l.n1, n2: l.n2, mode: l.mode, a1: l.a1, b1: l.b1, a2: l.a2, b2: l.b2 })),
    bodyForce: { xb: m.bodyForce.xb, yb: m.bodyForce.yb },
  };
  return pretty ? JSON.stringify(o, null, 1) : JSON.stringify(o);
}

export type ParseResult = { ok: true; model: Model } | { ok: false; error: string };

/** Parse and structurally validate imported JSON. Semantic checks (degenerate triangles, ...) live in validate.ts. */
export function parseModel(text: string): ParseResult {
  let j: unknown;
  try { j = JSON.parse(text); } catch (e) { return { ok: false, error: `This is not valid JSON (${(e as Error).message}).` }; }
  if (!isObj(j)) return { ok: false, error: 'Expected a JSON object at the top level.' };
  const m = emptyModel();
  if (typeof j.name === 'string') m.name = j.name;
  if (j.analysis !== 'planeStress' && j.analysis !== 'planeStrain') return { ok: false, error: '"analysis" must be "planeStress" or "planeStrain".' };
  m.analysis = j.analysis;
  if (typeof j.units === 'string' && ['lb-in', 'kip-in', 'N-mm', 'kN-m'].includes(j.units)) m.units = j.units as Model['units'];
  if (j.t !== undefined) { if (!isNum(j.t)) return { ok: false, error: '"t" must be a number.' }; m.t = j.t; }
  if (!Array.isArray(j.materials) || j.materials.length === 0) return { ok: false, error: '"materials" must be a non-empty list of {name, E, nu}.' };
  m.materials = [];
  for (const x of j.materials) {
    if (!isObj(x) || !isNum(x.E) || !isNum(x.nu)) return { ok: false, error: 'Each material needs numeric "E" and "nu".' };
    m.materials.push({ name: typeof x.name === 'string' ? x.name : `Material ${m.materials.length + 1}`, E: x.E, nu: x.nu });
  }
  if (!Array.isArray(j.nodes)) return { ok: false, error: '"nodes" must be a list of [x, y] pairs.' };
  m.nodes = [];
  for (const n of j.nodes) {
    const p = Array.isArray(n) ? n : isObj(n) ? [n.x, n.y] : [];
    if (p.length < 2 || !isNum(p[0]) || !isNum(p[1])) return { ok: false, error: `Node ${m.nodes.length + 1} must be [x, y] with numbers.` };
    m.nodes.push({ x: p[0], y: p[1] });
  }
  if (!Array.isArray(j.elements)) return { ok: false, error: '"elements" must be a list of {nodes:[i,j,m], mat}.' };
  m.elements = [];
  for (const e of j.elements) {
    const nn = Array.isArray(e) ? e : isObj(e) ? e.nodes : null;
    if (!Array.isArray(nn) || nn.length !== 3 || !nn.every(isNum)) return { ok: false, error: `Element ${m.elements.length + 1} needs exactly three node numbers.` };
    const el: Model['elements'][number] = { nodes: [nn[0], nn[1], nn[2]], mat: isObj(e) && isNum(e.mat) ? e.mat : 0 };
    if (isObj(e) && isNum(e.t)) el.t = e.t;
    m.elements.push(el);
  }
  const list = (k: string) => (Array.isArray(j[k]) ? (j[k] as unknown[]) : []);
  for (const s of list('supports')) {
    if (!isObj(s) || !isNum(s.node)) return { ok: false, error: 'Each support needs a numeric "node".' };
    m.supports.push({ node: s.node, ux: !!s.ux, uy: !!s.uy, ...(isNum(s.dx) ? { dx: s.dx } : {}), ...(isNum(s.dy) ? { dy: s.dy } : {}) });
  }
  for (const l of list('nodalLoads')) {
    if (!isObj(l) || !isNum(l.node)) return { ok: false, error: 'Each nodal load needs a numeric "node".' };
    m.nodalLoads.push({ node: l.node, fx: isNum(l.fx) ? l.fx : 0, fy: isNum(l.fy) ? l.fy : 0 });
  }
  for (const l of list('edgeLoads')) {
    if (!isObj(l) || !isNum(l.n1) || !isNum(l.n2)) return { ok: false, error: 'Each edge load needs numeric "n1" and "n2".' };
    const a1 = isNum(l.a1) ? l.a1 : 0, b1 = isNum(l.b1) ? l.b1 : 0;
    m.edgeLoads.push({ n1: l.n1, n2: l.n2, mode: l.mode === 'normal' ? 'normal' : 'global', a1, b1, a2: isNum(l.a2) ? l.a2 : a1, b2: isNum(l.b2) ? l.b2 : b1 });
  }
  if (isObj(j.bodyForce)) m.bodyForce = { xb: isNum(j.bodyForce.xb) ? j.bodyForce.xb : 0, yb: isNum(j.bodyForce.yb) ? j.bodyForce.yb : 0 };
  return { ok: true, model: m };
}

/** URL-hash sharing. Returns null when the model is too large for a sensible link. */
export function modelToHash(m: Model): string | null {
  const s = modelToJSON(m, false);
  if (s.length > 12000) return null;
  const bytes = new TextEncoder().encode(s);
  let bin = ''; bytes.forEach(b => (bin += String.fromCharCode(b)));
  return '#m=' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function modelFromHash(h: string): ParseResult | null {
  const mm = /^#m=([A-Za-z0-9_-]+)$/.exec(h);
  if (!mm) return null;
  try {
    const b64 = mm[1].replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    return parseModel(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
  } catch { return { ok: false, error: 'The link could not be decoded.' }; }
}

/** Parse pasted CSV / tab-separated text (Excel paste). Lines may start with a node/element number column; headers are skipped. */
export function parseTable(text: string): number[][] {
  const rows: number[][] = [];
  for (const line of text.split(/\r?\n/)) {
    const cells = line.trim().split(/[\s,;]+/).filter(Boolean);
    if (!cells.length) continue;
    const nums = cells.map(Number);
    if (nums.some(v => !Number.isFinite(v))) continue; // header or comment
    rows.push(nums);
  }
  return rows;
}
