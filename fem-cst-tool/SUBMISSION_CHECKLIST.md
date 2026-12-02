# What you still have to do by hand

1. **Create a GitHub repository** and push this folder (`fem-cst-tool/`) to its `main` branch.
   ```bash
   cd fem-cst-tool
   git init && git add . && git commit -m "CST FEM learning tool"
   git branch -M main
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```
2. **Turn on GitHub Pages:** repository → **Settings → Pages → Build and deployment → Source: GitHub Actions**. The push in step 1 (or **Actions → Build and deploy → Run workflow**) then builds and publishes the site. Your link will be `https://<you>.github.io/<repo>/`. If the first run happened before you enabled Pages, re-run it.
3. **Open the link and try it:** Examples → A, A′, B, C, D, E, F; step through each; export a model; open the link on a phone or another browser.
4. **Record a short demo** (screen recording) if your submission wants one: Example A steps 3–10, Example B step 10, then build a small mesh yourself.
5. **Write your own AI disclosure sentences** in `AI_DISCLOSURE.md` (marked section).
6. **Read `DECISIONS.md`** once, especially the note about the spec’s Example B [D] prefactor (the tool uses 57.692×10⁶, which matches all the other checkpoints).
7. **Submit:** the Pages link, `USER_GUIDE.md`, `TESTING.md`, source (zip of this folder without `node_modules` and `dist`, or the repo link), and `AI_DISCLOSURE.md`.
