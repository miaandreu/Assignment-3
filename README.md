# CST FEM Learning Tool

Interactive learning tool for **2D constant-strain-triangle (CST) finite elements**, plane stress **and** plane strain (Bonus Assignment #3). It teaches the manual procedure step by step like a worked Logan solution that rebuilds itself for any mesh you define: element formulation → assembly → loads → supports → solve → reactions → strains → stresses → plots.

- Static website, no backend, **no AI or network calls at runtime**. All math and all explanation text are deterministic code and templates.
- No limit on nodes or elements (tested with 1,600 elements).
- Built with Vite + React + TypeScript (strict), KaTeX, SVG, Vitest. Own linear-algebra module (Gaussian elimination that records every row operation; banded Cholesky for big meshes).

## Commands

```bash
npm install        # once
npm run dev        # local dev server
npm test           # all unit and UI smoke tests (74)
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ locally
```

Handy links while developing: `?ex=B&step=7&el=2` opens Example B at step 7 with element 2 selected (examples A, A', B, C, D, E, F).

## Using it

See [USER_GUIDE.md](USER_GUIDE.md) (also available in the app under **Help**). Start with the **Examples** menu.



## Source map

| Path | What |
|---|---|
| `src/linalg/` | Matrix, Gaussian elimination with recorded steps, inverse, banded Cholesky |
| `src/model/` | Data model, JSON (de)serialisation, validation, mesh generator, edit helpers |
| `src/fem/cst.ts` | Pure CST mathematics (shape functions, B, D, k, edge/body equivalents, principal, von Mises) |
| `src/fem/analyze.ts` | The whole pipeline; `stability.ts` rigid-body-mode check |
| `src/examples/` | Examples A–F |
| `src/ui/` | Editor, mesh view, 11 stage components, element inspector, KaTeX matrix views |
| `schema/model.schema.json` | JSON schema of exported models |

Documents: [DECISIONS.md](DECISIONS.md), [TESTING.md](TESTING.md), [RUBRIC_MAP.md](RUBRIC_MAP.md), [AI_DISCLOSURE.md](AI_DISCLOSURE.md).


Interactive learning tool for **2D constant-strain-triangle (CST) finite elements**, plane stress **and** plane strain (Bonus Assignment #3). It teaches the manual procedure step by step like a worked Logan solution that rebuilds itself for any mesh you define: element formulation → assembly → loads → supports → solve → reactions → strains → stresses → plots.

- Static website, no backend, **no AI or network calls at runtime**. All math and all explanation text are deterministic code and templates.
- No limit on nodes or elements (tested with 1,600 elements).
- Built with Vite + React + TypeScript (strict), KaTeX, SVG, Vitest. Own linear-algebra module (Gaussian elimination that records every row operation; banded Cholesky for big meshes).

## Commands

```bash
npm install        # once
npm run dev        # local dev server
npm test           # all unit and UI smoke tests (74)
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ locally
```

Handy links while developing: `?ex=B&step=7&el=2` opens Example B at step 7 with element 2 selected (examples A, A', B, C, D, E, F).

## Using it

See [USER_GUIDE.md](USER_GUIDE.md) (also available in the app under **Help**). Start with the **Examples** menu.

## Deploying to GitHub Pages

See the checklist in [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md). In short: push to a GitHub repo’s `main` branch, then in the repo choose **Settings → Pages → Build and deployment → Source: GitHub Actions**. The workflow in `.github/workflows/deploy.yml` tests, builds and deploys on every push. The Vite `base` is `./` (relative), so the same build works on `https://<user>.github.io/<repo>/` without further settings.

## Source map

| Path | What |
|---|---|
| `src/linalg/` | Matrix, Gaussian elimination with recorded steps, inverse, banded Cholesky |
| `src/model/` | Data model, JSON (de)serialisation, validation, mesh generator, edit helpers |
| `src/fem/cst.ts` | Pure CST mathematics (shape functions, B, D, k, edge/body equivalents, principal, von Mises) |
| `src/fem/analyze.ts` | The whole pipeline; `stability.ts` rigid-body-mode check |
| `src/examples/` | Examples A–F |
| `src/ui/` | Editor, mesh view, 11 stage components, element inspector, KaTeX matrix views |
| `schema/model.schema.json` | JSON schema of exported models |

Documents: [DECISIONS.md](DECISIONS.md), [TESTING.md](TESTING.md), [RUBRIC_MAP.md](RUBRIC_MAP.md), [AI_DISCLOSURE.md](AI_DISCLOSURE.md).
