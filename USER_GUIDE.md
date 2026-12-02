# User guide

This tool teaches the manual finite element procedure for 2D problems made of **constant strain triangles (CST)**, in plane stress and plane strain. It works like a Logan-style worked solution that rebuilds itself for whatever mesh you create. There is no hidden solver: every number in the results can be traced back through the steps on screen.

## 1. Screen layout

- **Left: model editor** with tabs Setup, Nodes, Elements, Supports, Loads and Mesh tools.
- **Centre: mesh view.** Click a triangle to select it, scroll to zoom, drag to pan, hover for values. The bar above it controls colours, deformed shape, labels, DOF numbers and loads.
- **Right: step-by-step solution** with 11 stages and an Element inspector. Use the buttons, the stage tabs, or the left/right arrow keys.
- **Header:** Examples, New, Export/Import JSON, Share link, number format (significant digits, scientific notation, factor out), matrix size, Conventions, Help and dark mode.

## 2. Try an example first

Open **Examples** and pick one. Each loads instantly and needs no further input.

| Example | What it shows |
|---|---|
| A | Plane stress, Logan Example 6.2 (2 elements, nodal loads) |
| A′ | The same plate with the load entered as an edge traction |
| B | The same plate in plane strain |
| C | Plane stress plus self-weight (body force) |
| D | A finer 8×4 mesh (generated) |
| E | A non-rectangular L-bracket, plane strain, mixed loads (128 elements) |
| F | A dam with a linearly varying (hydrostatic) edge load |

## 3. Defining your own model

### Setup tab
- Choose **Plane stress** (thin plate, σz = 0) or **Plane strain** (long body, εz = 0). Plane strain is analysed for a unit-thickness slice, so keep t = 1 unless you have a reason.
- Choose a **unit label** (lb–in, kip–in, N–mm, kN–m). The tool does not convert units; you must enter consistent numbers. It warns if E looks wrong for the chosen system.
- Edit the **materials** table (E, ν). Elements choose a material in the Elements tab.

### Nodes tab
- Type coordinates, press **+ node**, or press **Click to add nodes** and click on the canvas (optionally with grid snapping).
- Paste a block of numbers from Excel (`x y` or `n x y` per line) with **Paste nodes**.
- Node numbers are the row numbers. Deleting a node removes the elements and loads attached to it and renumbers the rest.

### Elements tab
- Enter the three node numbers i, j, m of each triangle, or press **Click 3 nodes** and click three nodes on the canvas. You can paste `i j m` rows too.
- Order does not matter: clockwise input is reordered to counterclockwise automatically and a notice tells you.
- Each element has a material and an optional thickness override.

### Mesh tools tab
- **Rectangle generator:** Lx, Ly, nx, ny and the diagonal pattern (/, \, alternating, crossed with a centre node). It only fills the tables; you can edit the result.
- **Renumber nodes** (reverse Cuthill–McKee) to reduce the matrix bandwidth; it reports the bandwidth before and after.

### Supports tab
- Each row fixes u, v or both at a node. Fixed = both ticked; a roller that is free to move in y = only u ticked.
- Enter a value in *prescribed u / v* for a nonzero support displacement.
- **Quick add** puts supports on every node along a line such as x = 0.

### Loads tab
- **Nodal forces** Fx, Fy at any node.
- **Edge (surface traction) loads:** choose an element and one of its edges, then enter the traction at both ends (equal values mean uniform, different values mean linearly varying). *Global* mode gives px, py. *Normal/tangent* mode gives pn (positive outward, so pressure is negative) and pt. The two nodes must be an element edge; otherwise you get an error.
- **Body force** Xb, Yb per unit volume (e.g. Yb = −ρg for self-weight).

## 4. The solution steps

1. **Model definition:** summary, materials, and all input checks.
2. **DOF numbering:** node n owns DOFs 2n−1 (u) and 2n (v); each element’s ID array.
3. **Element formulation** for any element (pick it above the step, or click it in the mesh): area, α β γ, shape functions (with small shaded plots), [B], [D] (symbolic then numeric, plane stress or strain), [B]ᵀ[D] and [k]. Switch on **factor out** in the header to see matrices as “scalar × integer matrix” like the textbook.
4. **Assembly:** step through the elements; see each [k] spread to global size, the running sum, the highlighted cells, and a worked example of two entries adding.
5. **Loads:** the equivalent-nodal-force formula and numbers for every nodal, edge and body load, the element load vectors, and the global {F} with each entry’s source.
6. **Boundary conditions:** free and constrained DOFs, the full equation with unknown reactions, struck-out rows and columns, and the reduced system (and the K_fc d_c term for prescribed displacements).
7. **Solve:** every Gaussian-elimination row operation and the back substitution, or the textbook {d} = [K]⁻¹{F} for small systems; then the displacement table.
8. **Reactions:** R = K_cf d_f + K_cc d_c − F_c with the row-by-row product, and a global equilibrium check.
9. **Strains:** {ε} = [B]{d}ᵉ with the element’s six nodal displacements shown.
10. **Stresses:** {σ} = [D][B]{d}ᵉ, σz or εz, principal stresses and angle, von Mises.
11. **Plots:** deformed mesh (dashed = original, with the scale factor stated), per-element contours of σx, σy, τxy, σ1, σ2, σvm, εx, εy, γxy and |u|, and an optional smoothed (nodal-average) view that is clearly labelled as an average.

### Element inspector
Click a triangle, then open **🔍 Element inspector**: its geometry, β/γ, [B], [D], [k], its ID array and where its entries land in the global [K] and {F} (highlighted).

### Large models
Matrices bigger than 12 × 12 are shown as scrollable tables with sticky DOF labels; use **Show only node(s)** to focus (the assembly step pre-focuses on the selected element’s nodes). Beyond 400 DOFs the global [K] is shown as a sparsity pattern plus the element’s own 6×6 block. The solver switches to a banded Cholesky factorisation for more than 60 free DOFs (and the Solve step says so). Node and element labels hide automatically on big meshes.

## 5. Saving and sharing

- **Export JSON / Import JSON** is the primary way to save your model (format: `schema/model.schema.json`).
- **Share link** puts the model in the page address (small models only).
- The model is also remembered in your browser automatically.

## 6. What the warnings and errors mean

| Message | Meaning and fix |
|---|---|
| Duplicate nodes | Two nodes are at the same place, so the triangles are not connected through them. Delete one and update the elements. |
| Missing node / repeated node | An element refers to a node number that does not exist, or lists one node twice. |
| Degenerate element | The three corners are collinear or coincide (area ≈ 0). Move a node or delete the element. |
| Sliver | A very thin triangle (aspect ratio above 10). CST accuracy drops; refine the mesh. |
| Unconnected node | A node belongs to no element. It is ignored and held at zero. |
| Overlapping elements | Two triangles share interior area. A mesh must only share edges and corners. |
| E, t or ν invalid | E and t must be positive; ν must lie in (−1, 0.5). In plane strain a ν near 0.5 makes the equations ill-conditioned. |
| Edge load not on an element edge | The two nodes are not two corners of one triangle. Nothing is applied until you fix it. |
| Interior edge load | The edge is shared by two elements; the load is applied once, to the first. |
| Model cannot be solved: it can still translate / rotate | Not enough supports. The message names the free motion (e.g. “translate rigidly in x”, “rotate rigidly about node 2”) and what to add. |
| Zero pivot / mechanism near node k | Part of the mesh is only joined at a corner, or a piece is unsupported. |
| Clockwise element reordered | Information only: j and m were swapped to get a positive area. |

## 7. Keyboard and accessibility

Arrow keys move between stages (when no text box has focus); every control is a real button, input or select with a visible focus ring, and elements can be chosen with the element picker or the Elements table as well as by clicking in the mesh. Light and dark themes follow your system setting and can be toggled in the header. A model can also be opened straight from a link such as `?ex=B&step=7&el=2`.

## 8. Privacy and AI

The tool runs entirely in your browser. It makes **no network requests** and contains **no AI**: all numbers and all explanation text come from fixed formulas and text templates, so the same input always gives the same output.
