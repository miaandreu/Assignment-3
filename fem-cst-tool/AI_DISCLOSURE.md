# AI usage disclosure

> **Draft for you to edit.** The paragraph below is a starting point written during development; replace or extend it with your own words, especially the part marked below.

This learning tool was developed with AI assistance (Claude Code, Anthropic). The AI helped write the TypeScript/React source code, the unit tests, and the documentation, working from a specification I wrote. The finite element formulation (CST shape functions, [B], [D] for plane stress and plane strain, [k] = tA[B]ᵀ[D][B], equivalent nodal loads, assembly, reduction, reactions, strains, stresses, principal and von Mises stresses) follows Logan, *A First Course in the Finite Element Method*, Chapter 6, and I checked it as follows: (1) automated tests compare the tool’s output with Logan Example 6.2 (global stiffness matrix, displacements, reactions, stresses) and with an independent calculation I recomputed for the plane strain, body-force and edge-traction variants; (2) tests of basic properties (partition of unity, rigid-body modes, rank-3 element stiffness, patch test, node-order and rotation invariance, equilibrium); (3) manual comparison against the textbook, documented in TESTING.md. While checking the specification’s checkpoints, one prefactor in the plane strain example (E/((1+ν)(1−2ν))) was found to be misquoted; the tool uses the correct value, as explained in DECISIONS.md.

**The running tool makes no AI calls.** It has no LLM, chatbot or external service dependency of any kind: all calculations and all explanatory text are produced by deterministic code and text templates, and identical input always gives identical output. The only AI involvement is in how the source code was written.

**My own words (to be completed by the student):**

> _[Write here, in your own words, what you did yourself, what you asked the AI to do, what you checked or changed, and what you learned.]_
