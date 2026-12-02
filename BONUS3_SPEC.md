# Bonus Assignment #3 — Interactive 2D CST (Triangular Element) FEM Learning Tool
## Build specification for Claude Code

Read these files in full before planning anything:
- `docs/Bonus-Assignment-3.pdf`: the assignment (requirements, rubric, submission list)
- `docs/Bonus-assignment-3-test-case.pdf`: Logan §6.5, Example 6.2 (plane stress plate, 2 CST elements)

This is the third tool in a series. Bonus 1 was a truss tool and Bonus 2 a 2D/3D beam/frame tool,
built with the same stack and the same "textbook walkthrough" philosophy. Keep that style:
the app **teaches the manual FEM procedure step by step**, like a worked Logan solution that updates
to whatever mesh the user builds. It is not a black-box solver. Every number in a final result must be
traceable back through the intermediate steps shown on screen.

Work in phases (see the end of this file). At the end of each phase, run the tests, fix failures, and give
a short summary. Do not stop to ask questions unless something is truly blocking: make a reasonable
choice, record it in `DECISIONS.md`, and keep going.

---

## 1. Hard constraints (from the assignment)

1. **Both plane stress and plane strain** are mandatory, selectable per model, and the walkthrough must
   explain the difference wherever it matters ([D], thickness, σz / εz).
2. **No hard-coded meshes and no fixed limit on nodes or elements.** Users define geometry, nodes,
   connectivity, materials, thickness, loads and supports in the UI without touching source code.
3. **Loads:** nodal forces, **distributed edge (surface traction) loads** and **body forces**, each with
   its equivalent-nodal-force calculation shown.
4. **No AI at runtime.** No LLM, chatbot or external AI API calls of any kind. All math and all explanation
   text come from deterministic code and templates. Identical input → identical output.
5. **Static website, no backend**, deployable to GitHub Pages so I can submit a link.
6. **Validation:** clearly report invalid input, **degenerate triangles** (zero or near-zero area, collinear
   nodes), clockwise node ordering (auto-fix with a notice), and **insufficiently constrained or unstable
   models** (singular reduced K, with the free rigid-body motion named in words).
7. Two built-in demos at minimum (one plane stress, one plane strain), each runnable with one click
   and no extra input. Section 7 below has more.

## 2. Tech stack (same as Bonus 2)

- Vite + React + TypeScript (strict).
- KaTeX for all equations and matrices (real `bmatrix`, with DOF labels on the rows and columns).
- SVG for the mesh view (pan and zoom), with contour fills drawn per element.
- Own linear-algebra module in TypeScript (Float64Array) so solution steps can be displayed:
  Gaussian elimination with partial pivoting that **records each row operation**; for big systems,
  summarize after the first N steps with an "expand" option.
- Vitest for unit tests.
- Model persistence: JSON import/export (primary) + URL-hash sharing. localStorage only as a convenience.
- CSV/paste import for node and element tables (students can paste from Excel).

## 3. FEM specification (implement exactly, and show all of it in the UI)

### 3.1 Conventions panel (in-app)
- Right-handed global x, y. 2 translational DOFs per node: node n (1-based) owns DOFs
  2n−1 (u_n) and 2n (v_n). Show this as a table and as an ID array per element.
- Element node order i, j, m **counterclockwise** (Logan notation). If the user enters clockwise order,
  reorder automatically and say so.
- Units: the user picks a unit-system label (lb–in, kip–in, N–mm, kN–m). No conversion, only labels.
  Warn if E looks implausible for the chosen system.

### 3.2 CST element: show every one of these as its own sub-step, with numbers substituted
1. Node coordinates of i, j, m in a table.
2. Area: 2A = xi(yj − ym) + xj(ym − yi) + xm(yi − yj), with the numbers plugged in.
   Flag A ≤ tolerance × (element size)² as degenerate.
3. Shape-function coefficients (Logan Eq. 6.2.10):
   αi = xj·ym − yj·xm, βi = yj − ym, γi = xm − xj (and the cyclic versions for j and m),
   each written like the textbook: "βi = yj − ym = 10 − 10 = 0".
4. Shape functions N_i = (αi + βi·x + γi·y)/(2A), etc. Show them, and check that ΣN = 1 and
   N_i(node i) = 1. Optional mini-plot of each N as a shaded triangle.
5. [B] (3×6) = (1/2A)·[[βi,0,βj,0,βm,0],[0,γi,0,γj,0,γm],[γi,βi,γj,βj,γm,βm]].
   Explain that [B] is constant, so strain and stress are constant over the element (the "constant
   strain triangle").
6. [D]:
   - Plane stress: E/(1−ν²)·[[1,ν,0],[ν,1,0],[0,0,(1−ν)/2]]
   - Plane strain: E/((1+ν)(1−2ν))·[[1−ν,ν,0],[ν,1−ν,0],[0,0,(1−2ν)/2]]
   Show the symbolic form, then with numbers. Short explanation of when each applies
   (thin plate with σz = 0 vs. long body with εz = 0). Warn when ν → 0.5 in plane strain.
7. [k] = t·A·[B]ᵀ[D][B]. Show [B]ᵀ[D] first, then the product, as Logan does in
   Eqs. 6.5.9 through 6.5.12. Plane strain uses t = 1 (unit thickness) by default, and the UI explains that.
   Label rows and columns with the element's DOFs (e.g. u1 v1 u3 v3 u2 v2).
8. **"Factor out" display option**: show a matrix as scalar × integer-ish matrix, e.g.
   (375,000/0.91) × [...], to match the textbook.

### 3.3 Assembly
- Connectivity table and per-element local-to-global DOF map (ID arrays).
- Show each element [k] expanded to global size (zero rows and columns shown faint), like Logan
  Eqs. 6.5.20 and 6.5.21, then the running sum after adding element 1, 2, …
- Highlight the cells each element touches. Explain "entries with the same row and column labels add".
- Selected-element inspector (required by the assignment): click a triangle → its geometry, β/γ, [B],
  [D], [k], its ID array, and its **highlighted contribution inside global [K] and global {F}**.

### 3.4 Loads → equivalent nodal forces (show formula, numbers and result for each)
- **Nodal forces** Fx, Fy at any node.
- **Edge (surface traction) loads** on an element edge (pick element + edge, or pick two boundary nodes).
  Components normal/tangential or global px, py; uniform or linearly varying (p1 → p2).
  Edge length L, thickness t:
  - uniform p: each edge node gets p·t·L/2
  - linear p1→p2: node 1 gets t·L·(2p1 + p2)/6, node 2 gets t·L·(p1 + 2p2)/6.
  Show the integral {f_s} = ∫ [N_s]ᵀ{T} dS (Logan Eq. 6.3.7) and its evaluation on that edge.
- **Body forces** (Xb, Yb per unit volume, e.g. self-weight ρg): each element node gets
  Xb·t·A/3, Yb·t·A/3, with the formula and numbers shown.
- Element load vectors {f}^(e), then the assembled global {F}, with each entry labeled by where it came
  from (applied nodal load, edge load on element e, body force from element e).

### 3.5 Boundary conditions and the reduced system
- Per-node supports: fixed (u and v), roller-x, roller-y, plus per-DOF custom. Nonzero prescribed
  displacements are allowed: move K_fc·d_c to the right-hand side and **show that step**.
- Show the full [K]{d} = {F} with unknown reactions in {F} (Logan Eq. 6.5.23), then a
  **strike-through** of the constrained rows and columns, then the reduced system (Eq. 6.5.24).
- List free vs. constrained DOFs and show K_ff, K_fc, K_cf, K_cc.

### 3.6 Solve
- Show the reduced system, then Gaussian elimination row operations, then back substitution.
  Also offer the textbook "{d} = [K]⁻¹{F}" view (show K⁻¹ for small systems, ≤ 12 free DOFs).
- Nodal displacement table with DOF labels and units.

### 3.7 Post-processing
- **Reactions** from the ORIGINAL equations: R = K_cf·d_f + K_cc·d_c − F_c. Show the row-by-row
  product for at least one reaction. Global equilibrium check: Σ reactions + Σ applied loads ≈ 0.
- **Element strains** {ε} = [B]{d}^(e) (show the element's 6 nodal displacements pulled from the global
  vector, then the product).
- **Element stresses** {σ} = [D][B]{d}^(e) (Logan Eqs. 6.5.28–6.5.33 style).
  - Plane strain: also σz = ν(σx + σy), and say that εz = 0.
  - Plane stress: also εz = −ν(σx + σy)/E, and say that σz = 0.
- Principal stresses σ1, σ2, principal angle θp (Logan Eqs. 6.5.35–6.5.36), and von Mises stress
  (Eq. 6.5.37, including σz for plane strain).
- **Visualization:** original mesh (dashed) and deformed mesh (solid) with an adjustable, stated scale
  factor; per-element contour fill for a selected quantity (σx, σy, τxy, σ1, σ2, σVM, εx, εy, γxy,
  |u|) with a legend and units; optional nodal-averaged smoothed view clearly labeled as averaged.
  Hover on an element or node shows its values.

### 3.8 Stability and validation checks (student-friendly messages)
- Duplicate nodes, elements referencing missing nodes, repeated node in one element, degenerate or
  sliver triangles (also warn on a poor aspect ratio), unconnected nodes, nonpositive E or t,
  ν outside (−1, 0.5), overlapping elements (bonus).
- No supports, or too few: detect zero or tiny pivots relative to the matrix scale, then explain the
  mechanism in words: "The model can still translate in x" / "can rotate rigidly about node 2;
  add a support in x or y at another node." Check the three rigid-body modes (two translations, one
  rotation) against the constrained DOF set before solving.
- Edge loads placed on an edge that is not an element edge → error, not a silent skip.

## 4. Solution stepper (each one a navigable stage, per assignment §2.1)
1. Model definition and mesh drawing (node/element labels, DOF arrows toggle, supports, load arrows,
   material table, plane stress/strain badge).
2. DOF numbering and ID arrays.
3. Element formulation (per element: area → β, γ → N → [B] → [D] → [k]); element picker.
4. Global stiffness assembly (step through element by element).
5. Loads: equivalent nodal forces → element load vectors → global {F}.
6. Boundary conditions → partition → reduced equations.
7. Solve → nodal displacements.
8. Reactions and equilibrium check.
9. Strains.
10. Stresses (plus principal stresses and von Mises).
11. Deformed shape and contour plots.

Each step has a short explanation generated from templates with the real numbers substituted, e.g.
"Element 2 connects nodes 1, 4, 3, so its DOFs u1 v1 u4 v4 u3 v3 map to global rows and columns 1, 2, 7, 8, 5, 6."
Also a "Why this step?" box for every stage.

## 5. Mesh input (generality is graded)
- Tables for nodes and elements with add/delete/edit rows; paste a CSV block.
- Click-to-add nodes on the canvas (snap-to-grid option), then click 3 nodes to make a triangle.
- **Rectangle mesh generator** (a helper, not a limit): Lx, Ly, nx, ny, diagonal pattern
  (/, \, alternating, crossed with a center node). Generates editable nodes and elements.
- Ability to renumber nodes (and show how bandwidth changes, as a bonus).
- Large models: scrollable matrices with sticky DOF labels, "show only rows and columns for node n /
  element e", sparse-pattern view of [K], significant-figure and scientific-notation controls.
  Detailed hand-calc text is shown for a chosen element, while summary tables cover all elements.

## 6. UI / UX
- Layout: left = model editor, center = mesh view, right/bottom = step-by-step panel with Next / Back /
  jump-to-step. Must be usable by a student with no programming experience.
- Examples menu (loads demos instantly), Help panel (the user guide), Conventions panel.
- Light and dark mode, responsive, keyboard navigation for the stepper.

## 7. Built-in examples and verified checkpoints

All of these must load from the Examples menu. The checkpoints were recomputed independently and match
Logan where Logan gives values. Tests must hit them to the stated tolerance (or textbook rounding).

### Example A: Plane stress, Logan Example 6.2 (the given test case). Units lb, in.
- E = 30×10⁶ psi, ν = 0.30, t = 1 in.
- Nodes: 1 (0, 0), 2 (0, 10), 3 (20, 10), 4 (20, 0).
- Elements (i, j, m exactly as Logan): **E1 = (1, 3, 2)**, **E2 = (1, 4, 3)**.
- Supports: nodes 1 and 2 fixed. Loads: F3x = +5000 lb, F4x = +5000 lb
  (Logan's statically equivalent version of T = 1000 psi on the 10 in. right edge, x = 20).
- Checkpoints:
  - E1: A = 100 in²; β = (0, 10, −10), γ = (−20, 0, 20) for (i, j, m) = (1, 3, 2).
  - E2: β = (−10, 10, 0), γ = (0, −20, 20) for (1, 4, 3).
  - [D] = (30×10⁶/0.91)·[[1, 0.3, 0],[0.3, 1, 0],[0, 0, 0.35]].
  - Global [K] = (375,000/0.91) ×
    ```
    [ 48    0  -28   14    0  -26  -20   12 ]
    [  0   87   12  -80  -26    0   14   -7 ]
    [-28   12   48  -26  -20   14    0    0 ]
    [ 14  -80  -26   87   12   -7    0    0 ]
    [  0  -26  -20   12   48    0  -28   14 ]
    [-26    0   14   -7    0   87   12  -80 ]
    [-20   14    0    0  -28   12   48  -26 ]
    [ 12   -7    0    0   14  -80  -26   87 ]   (DOF order u1 v1 u2 v2 u3 v3 u4 v4)
    ```
  - Displacements (×10⁻⁶ in): d3x = 609.6, d3y = 4.2, d4x = 663.7, d4y = 104.1.
  - Reactions: R1x = −5000, R2x = −5000, R1y = −3002.4, R2y = +3002.4 lb (ΣFx = 0, ΣFy = 0).
  - Stresses: E1 σx = 1005, σy = 301, τxy = 2.4 psi; E2 σx = 995, σy = −1.2, τxy = −2.4 psi.
  - E2 principal: σ1 ≈ 995 psi, σ2 ≈ −1.1 psi, θp ≈ 0°.
  - Sanity note to display: the 1D bar estimate PL/AE = 670×10⁻⁶ in.

### Example A′: same as A, but the load is entered as an EDGE TRACTION
- Uniform px = 1000 psi on edge 3–4 (x = 20, length 10, t = 1).
- Must produce the same equivalent nodal forces (5000 lb each at nodes 3 and 4) and an identical solution.
  This is the demo for distributed edge loads.

### Example B: Plane strain version of the same plate (my required plane strain demo)
- Same geometry, elements, supports, E, ν; plane strain with t = 1 (unit thickness); same 5000 lb
  nodal loads (or the A′ edge traction).
- [D] = E/((1+ν)(1−2ν))·[[0.7, 0.3, 0],[0.3, 0.7, 0],[0, 0, 0.2]], with E/((1+ν)(1−2ν)) = 41.2088×10⁶ psi.
- Checkpoints (recomputed independently):
  - Displacements (×10⁻⁶ in): d3x = 507.49, d3y = 21.44, d4x = 593.26, d4y = 150.10.
  - Reactions: R1x = R2x = −5000 lb, R1y = −4329.9 lb, R2y = +4329.9 lb.
  - E1: εx = 25.375e−6, εy = 0, γxy = 1.072e−6; σx = 1024.74, σy = 439.18, τxy = 12.37,
    σz = 439.18 psi.
  - E2: εx = 29.663e−6, εy = −12.866e−6, γxy = −1.072e−6; σx = 975.26, σy = −6.19,
    τxy = −12.37, σz = 290.72 psi.
  - The walkthrough should comment on how plane strain stiffens the model compared with Example A
    (smaller displacements, nonzero σz).

### Example C: Plane stress with BODY FORCE (self-weight) added to Example A
- Example A plus a body force Yb = −0.2836 lb/in³ (steel, ρg), plate in the x–y plane with gravity in −y.
- Each element: total weight = 0.2836·1·100 = 28.36 lb, so 9.453 lb per node in −y.
- Checkpoints: d3x = 611.00, d3y = −3.63, d4x = 662.07, d4y = 95.93 (×10⁻⁶ in);
  ΣRy = +56.72 lb (equals total weight); E1 σ = (1007.15, 302.15, −2.10), E2 σ = (992.85, −0.84,
  −3.58) psi.

### Example D: A finer mesh of the same plate (shows generality and convergence)
- The rectangle generator on 20×10 with e.g. 8×4 cells, plane stress, same edge traction.
  The right-edge average u should approach ≈ 670×10⁻⁶ in, and σx should approach 1000 psi away from the
  wall. Test: equilibrium to 1e−8 relative and Σ reactions = −10,000 lb in x.

### Example E: Something non-rectangular
- e.g. an L-bracket or a plate with a notch, mixed edge load plus nodal load, at least 30 elements,
  plane strain. Test: global equilibrium plus a symmetry check if the model is symmetric.

(Optional extra if time allows: a linearly varying edge load demo, e.g. hydrostatic pressure on a
dam cross-section in plane strain, checked by Σ of equivalent forces = resultant of the triangle load.)

## 8. Tests (Vitest; all must pass before a phase is called done)
- [B]: ΣN = 1; [B]·(rigid translation) = 0; [B]·(rigid rotation) = 0.
- [k]: symmetric, positive diagonal, three zero-energy rigid-body modes (rank 3 for a 6×6 CST).
- Patch test: a constant-strain displacement field imposed on the boundary of an irregular mesh
  reproduces that strain exactly in every element.
- Node-order invariance: entering (i, j, m) in any cyclic or reversed order gives the same element results
  (after the CCW fix).
- Rotation invariance: rotating the whole model rotates the displacements correspondingly.
- Examples A, A′, B, C match the checkpoints above (A to textbook rounding, the rest to 0.1%).
- A ≡ A′ (edge-traction conversion).
- Body force: Σ equivalent nodal forces = total body force.
- Linear edge load: Σ equivalent forces = resultant, and moment about node 1 matches.
- Instability detection: no supports → three modes reported; supports in x only → y-translation reported;
  a single pinned node → rotation about that node reported. Degenerate triangle rejected with a message.
- Determinism: same JSON in → byte-identical results out.
- Scale: a generated 40×20-cell mesh (1,600 elements) solves, and the UI stays responsive
  (lazy-render big matrices; use a banded/sparse path for the solve, and say so in the step text).

## 9. Deliverables (match the assignment's submission list)
1. The working app with a GitHub Actions workflow that builds and deploys to GitHub Pages on push to main,
   plus the correct Vite `base`. Tell me exactly how to turn on Pages.
2. `USER_GUIDE.md` (also inside the app as Help): how to define or modify a triangular mesh (tables,
   click-to-add, CSV paste, generator), choose plane stress/strain, apply supports, nodal/edge/body loads,
   navigate the steps, inspect an element, export/import, and what each warning means.
3. Built-in demo cases (Examples A–E) that run with no setup, plus `TESTING.md` showing the
   hand-calc comparison for A and B.
4. Clean, commented source and a README (`npm install`, `npm run dev`, `npm test`, `npm run build`).
5. `AI_DISCLOSURE.md`: a draft paragraph saying the tool was developed with AI assistance (Claude Code),
   what was AI-assisted, how I verified it (tests plus textbook checkpoints), and stating that the
   running tool makes no AI calls. Leave a clearly marked spot for my own words.
6. `DECISIONS.md`: conventions, CCW reordering, plane-strain thickness, solver choices, tolerances.
7. `RUBRIC_MAP.md`: a table mapping each rubric item (2 + 2 + 2 + 1 + 2 + 1 = 10 points) to the
   screens and files that satisfy it.

## 10. Phases
- **Phase 1:** Scaffold, data model (nodes, elements, material, analysis type, thickness, supports, nodal
  / edge / body loads) with JSON schema and validation, linear-algebra module with step recording,
  unit tests.
- **Phase 2:** CST engine (geometry, β/γ, N, B, D for both formulations, k, assembly, load conversion,
  BCs, solve, reactions, strains, stresses, principal and von Mises) plus tests for Examples A, A′, B, C.
- **Phase 3:** UI: editor tables, SVG mesh view, stepper with all 11 stages, element inspector,
  KaTeX matrices with factor-out display.
- **Phase 4:** Deformed shape, contour plots, mesh generator, click-to-add, CSV paste, Examples D and E.
- **Phase 5:** Large-model views, error and mechanism messages, Help, dark mode, accessibility,
  performance.
- **Phase 6:** Docs, deployment workflow, final full test run, and a short checklist of what I still
  have to do by hand (enable Pages, record a demo, write my own AI disclosure sentences).

Begin with Phase 1. First, summarize your understanding of the test-case PDF (the figure, the element
numbering, and the expected results), and confirm the checkpoints in Section 7 against it.
