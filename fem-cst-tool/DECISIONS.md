# DECISIONS

Choices made while building (kept short; each is something a grader or a user might ask "why?").

## Spec/checkpoint findings
- **Spec location:** `BONUS3_SPEC.md` and the two PDFs live in `~/Desktop/fem-cst-tool/` (the session started in `~/Desktop/docs`, which holds Bonus 2 material). The app is built in `fem-cst-tool/`.
- **Example B [D] prefactor.** Spec §7 says E/((1+ν)(1−2ν)) = 41.2088×10⁶ psi. The correct value is 30×10⁶/(1.3·0.4) = **57.6923×10⁶ psi**, so [D] = 57.6923e6·[[0.7,0.3,0],[0.3,0.7,0],[0,0,0.2]] (D11 = 40.38e6). (41.2088 = 57.6923/1.4, probably a slip.) Every *other* Example B checkpoint (displacements, reactions, strains, stresses, σz) matches my independent calculation and the app, so only the quoted prefactor is wrong. The app uses the correct value.
- Examples A and C checkpoints match to textbook rounding (A: d3y 4.16 vs Logan 4.2; E1 σx 1004.8 vs 1005; σ2 of E2 is −1.207 vs Logan's rounded −1.1). C's quoted displacements are given to 2–3 decimals, so the test tolerance is 0.01 ×10⁻⁶ in.

## Conventions
- Node n has DOFs 2n−1 (u) and 2n (v) (1-based). Nodes are numbered by their row in the Nodes table; deleting/renumbering a node rewrites every reference.
- Elements are (i, j, m). Clockwise input is detected from the sign of 2A and **j and m are swapped** (a notice is shown). Cyclic permutations already are CCW and are untouched.
- Units are labels only (lb–in, kip–in, N–mm, kN–m); no conversion. E plausibility ranges per system are in `model/types.ts`.
- Edge traction sign: **normal mode** pn is positive *outward* (tension), pt is along the outward normal rotated +90° (counterclockwise). Pressure is therefore negative pn. Global mode gives (px, py) directly.
- Edge loads are entered as two nodes (n1→n2) and must be an element edge, otherwise it is an error. An interior edge (shared by 2 elements) gives a warning and the load is applied once, to the first owner.
- Body force (Xb, Yb) is per unit volume and applies to all elements.
- Materials are a table; each element picks one. Thickness is a model default with an optional per-element override.

## Plane strain thickness
- Plane strain uses t = 1 (unit slice) by default and the UI says so. Another t is allowed with an info notice (stresses unaffected; forces scale).
- σz = ν(σx+σy) and εz = 0 are shown; plane stress shows σz = 0 and εz = −ν(σx+σy)/E. von Mises includes σz in both cases (zero for plane stress).
- ν > 0.45 in plane strain gives a warning (1/(1−2ν) ill-conditioning); ν outside (−1, 0.5) is an error.

## Tolerances
- Element quality q = 2A / Lmax². Error if q < 1e−6 (degenerate / collinear); warning if q < 0.1 (sliver, aspect ratio > 10). Equilateral is 0.866, a right isosceles 0.5.
- Equilibrium check: |ΣR + ΣF| < 1e−8 × max|F|.
- Pivot tolerance: 1e−12 × largest |K| entry (Gauss), 1e−11 × largest diagonal (Cholesky).
- Overlap detection uses separating axes with tolerance 1e−9 × bounding size (touching edges/corners are not overlaps).

## Solver
- Reduced system with ≤ 60 free DOFs: dense Gaussian elimination with partial pivoting; **every row operation is recorded** and displayed; K⁻¹ is shown for ≤ 12 free DOFs.
- Larger: symmetric banded Cholesky on the reduced matrix (bandwidth from connectivity). The step text says so. 1,600 elements (≈1,700 DOFs) solve in well under a second.
- Global [K] is stored banded. A dense copy for display exists only when ndof ≤ 400; bigger models use the sparse pattern view and per-node/element focused views.
- Nonzero prescribed displacements: F_f − K_fc·d_c is solved and shown.
- Reactions: R = K_cf d_f + K_cc d_c − F_c from the *original* K (F_c includes any load applied at a constrained DOF).
- Unconnected nodes: warning; their DOFs are fixed at zero and excluded.

## Stability
- Checked **before** factoring, per connected piece of mesh: build the 3 rigid-body modes (Tx, Ty, rotation about the piece's centroid), evaluate them on the constrained DOFs, and take the null space. Each remaining free motion is named in words (translate in x / y / direction, rotate about node n or point). A zero pivot during the solve is the fallback ("local mechanism near node k").

## No AI at runtime
- No network calls of any kind; all explanation text comes from templates in `src/ui/` with numbers substituted.

## UI / delivery choices
- **Vite `base: './'`** (relative asset URLs) instead of a hard-coded `/<repo>/`, so the same build works on any GitHub Pages project or user site. No client-side router is used (state lives in the URL hash), so relative paths are safe.
- **Persistence:** JSON import/export is the primary save path; the URL hash (`#m=...`) shares small models (< 12,000 characters); localStorage restores the last model as a convenience only. `?ex=B&step=7&el=2` opens an example at a given step (for demos and documentation).
- **Matrices:** up to 12×12 are real KaTeX arrays with DOF labels; larger ones are scrollable tables with sticky labels, a "show only node(s)" filter (pre-set to the selected element's nodes in the assembly step) and a 40×40 render cap. Dense global [K] only up to 400 DOFs; otherwise a canvas sparsity view.
- **Large-model labels:** element labels hide above 70 elements, node labels above 200 nodes, DOF arrows above 60 nodes.
- **Contours:** viridis (colour-blind-safe, perceptually ordered) with min/max legend; per-element fill is the raw CST result, the smoothed view is an area-weighted nodal average and is labelled as such.
- **Edge loads are entered per element edge** (two nodes) rather than free-form. An interior edge is a warning, not an error.
- **Per-element thickness and material** are supported in the data model (spec only required a model-wide thickness).
- **Examples:** A, A′, B, C, D (8×4 generated), E (L-bracket, 128 elements, plane strain, normal pressure + point load), F (dam, hydrostatic linear edge load, optional extra from the spec).
- **Solver choice for the walkthrough:** the displayed Gaussian elimination *is* the solver for ≤ 60 free DOFs (so every shown number is the number used); the banded Cholesky path is verified against it in the tests.
