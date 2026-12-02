# Testing and hand-calculation comparison

Run everything with `npm test` (74 tests, about 2 seconds). The suites are:

| File | What it checks |
|---|---|
| `src/linalg/linalg.test.ts` | Matrix ops, Gaussian elimination records every row operation, pivoting, singular detection, inverse, rank, banded Cholesky equals dense Gauss |
| `src/model/model.test.ts` | Every validation rule (duplicates, missing/repeated nodes, degenerate and sliver triangles, bad E/ν/t, unconnected node, overlap, edge not on an element edge, support problems), JSON round trip, URL hash, CSV paste |
| `src/fem/fem.test.ts` | CST maths and properties, Examples A, A′, B, C against the checkpoints, loads, invariances, patch test, instability detection, determinism, convergence (D), equilibrium (E, F), 1,600-element scale test |
| `src/ui/ui.test.tsx` | Server-renders all 11 stages, the inspector, the mesh view, the editor and Help for every example; invalid and unstable models; a 1,600-element render-time check |

In addition, the production build was opened in headless Chrome for examples A, B, C, E and F at each of the 11 steps and checked for crashes, `NaN` and KaTeX errors.

## Example A: Logan Example 6.2 (plane stress), tool vs. textbook

E = 30×10⁶ psi, ν = 0.3, t = 1 in; nodes 1 (0,0), 2 (0,10), 3 (20,10), 4 (20,0); E1 = (1,3,2), E2 = (1,4,3); nodes 1 and 2 fixed; F3x = F4x = 5000 lb.

| Quantity | Logan (Ch. 6.5) | Tool | Equation |
|---|---|---|---|
| A (both elements) | 100 in² | 100 | 6.5.3 |
| E1 β (i,j,m) / γ | (0, 10, −10) / (−20, 0, 20) | same | 6.5.5 |
| E2 β / γ | (−10, 10, 0) / (0, −20, 20) | same | 6.5.13 |
| [D] | 30×10⁶/0.91 · [[1, .3, 0],[.3, 1, 0],[0, 0, .35]] | same | 6.5.8 |
| [k] of E1 | 75,000/0.91 · [[140, 0, 0, −70, −140, 70], …] | same (test) | 6.5.12 |
| Global [K] | 375,000/0.91 · [[48, 0, −28, 14, 0, −26, −20, 12], …] | identical, all 64 entries (test) | 6.5.22 |
| d3x, d3y | 609.6, 4.2 (×10⁻⁶ in) | 609.58, 4.16 | 6.5.27 |
| d4x, d4y | 663.7, 104.1 | 663.70, 104.08 | 6.5.27 |
| E1 σx, σy, τxy | 1005, 301, 2.4 psi | 1004.8, 301.4, 2.40 | 6.5.31 |
| E2 σx, σy, τxy | 995, −1.2, −2.4 psi | 995.2, −1.20, −2.40 | 6.5.34 |
| E2 σ1, σ2, θp | 995, −1.1 psi, 0° | 995.2, −1.2, −0.14° (Logan rounds σ2 and θp) | 6.5.35–36 |
| Reactions R1x, R2x | (not printed; ΣFx = 0) | −5000, −5000 | |
| R1y, R2y | (not printed) | −3002.4, +3002.4 (ΣFy = 0) | |

The differences are only the textbook’s rounding (it rounds 609.58 to 609.6, 1004.8 to 1005, and so on). The bar estimate PL/AE = 670×10⁻⁶ in is displayed as a sanity note in step 7.

## Example A′: edge traction ≡ A

Uniform px = 1000 psi on edge 4–3 (L = 10 in, t = 1) gives f = p t L/2 = 5000 lb at each end node, i.e. exactly Logan’s nodal forces, and a bit-for-bit identical displacement vector (test `A′ ≡ A`).

## Example B: plane strain, hand calculation

Same geometry, loads and supports; plane strain, t = 1.

[D] = E/((1+ν)(1−2ν)) · [[1−ν, ν, 0],[ν, 1−ν, 0],[0, 0, (1−2ν)/2]]. With E = 30×10⁶ and ν = 0.3: (1+ν)(1−2ν) = 1.3 × 0.4 = 0.52, so the prefactor is **57.692×10⁶ psi** and [D] = 57.692×10⁶ · [[0.7, 0.3, 0],[0.3, 0.7, 0],[0, 0, 0.2]]. (The specification quoted 41.2088×10⁶; that number is a slip, and all other quoted checkpoints agree with 57.692×10⁶. See DECISIONS.md.)

Hand-check of one result, element 1 (i, j, m) = (1, 3, 2): the DOFs u1 v1 u3 v3 u2 v2 have displacements (0, 0, 507.49, 21.44, 0, 0)×10⁻⁶. With [B] = 1/200 · [[0,0,10,0,−10,0],[0,−20,0,0,0,20],[−20,0,0,10,20,−10]]:

- εx = 10·507.49/200 ×10⁻⁶ = 25.375×10⁻⁶
- εy = (−20 v1 + 0·v3 + 20 v2)/200 = 0, because v1 = v2 = 0
- γxy = 10·21.44/200 ×10⁻⁶ = 1.072×10⁻⁶
- σx = 57.692×10⁶(0.7 · 25.375 + 0.3 · 0)×10⁻⁶ = 1024.7 psi, σy = 57.692×10⁶(0.3 · 25.375)×10⁻⁶ = 439.2 psi, τxy = 57.692×10⁶(0.2 · 1.072)×10⁻⁶ = 12.37 psi, σz = ν(σx+σy) = 439.2 psi.

| Quantity | Tool | Checkpoint |
|---|---|---|
| d3x, d3y, d4x, d4y (×10⁻⁶ in) | 507.49, 21.44, 593.26, 150.10 | 507.49, 21.44, 593.26, 150.10 |
| R1x = R2x | −5000 | −5000 |
| R1y, R2y | −4329.9, +4329.9 | −4329.9, +4329.9 |
| E1 σx, σy, τxy, σz | 1024.74, 439.18, 12.37, 439.18 | same |
| E2 σx, σy, τxy, σz | 975.26, −6.19, −12.37, 290.72 | same |

Plane strain is stiffer than plane stress (d3x 507 vs 610 ×10⁻⁶ in) because εz = 0 adds constraint, and σz is nonzero.

## Example C: self-weight

Body force Yb = −0.2836 lb/in³; each element weighs 0.2836 × 1 × 100 = 28.36 lb, so each of its three nodes gets 9.453 lb downward. The tool reproduces d3x = 611.00, d3y = −3.63, d4x = 662.07, d4y = 95.93 (×10⁻⁶ in), ΣRy = +56.72 lb (equals the total weight), E1 σ = (1007.15, 302.15, −2.10) psi and E2 σ = (992.85, −0.84, −3.58) psi.

## Independent verification

The checkpoints were independently recomputed with a separate NumPy script (not part of the repository): all of Examples A, B and C agree with the tool to at least 4 significant figures. The only disagreement found was the quoted [D] prefactor for Example B described above.
