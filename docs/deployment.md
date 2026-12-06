# Deployment Guide — Pong (GitHub Pages)

Pong is a fully static Vite + Phaser game. It is built and deployed by **GitHub Pages** using the workflow in `.github/workflows/deploy-pages.yml`.

**Live URL:** https://dherrera-software.github.io/Pong/

---

## 1. How deployment works

On every push to `main` (or manual `workflow_dispatch`), GitHub Actions:

1. Checks out the repo
2. Sets up pnpm (version from `packageManager` in `package.json`)
3. Sets up Node.js 20
4. Runs `pnpm install --frozen-lockfile`
5. Runs `pnpm build-nolog`
6. Uploads `dist/` as a Pages artifact
7. Deploys it to GitHub Pages

The production Vite config (`vite/config.prod.mjs`) uses `base: './'`, so assets work correctly under the `/Pong/` subpath.

---

## 2. One-time GitHub setup

1. Open the repository on GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Push to `main` or run the workflow manually from the **Actions** tab.

After the workflow finishes, the game will be available at:

```text
https://dherrera-software.github.io/Pong/
```

---

## 3. Manual local build (optional)

```bash
pnpm install --frozen-lockfile
pnpm run build-nolog
```

The generated files are placed in `dist/`.

---

## 4. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Workflow fails on install | Confirm `pnpm-lock.yaml` is committed and matches `packageManager` in `package.json`. |
| 404 on assets after deploy | Confirm `base: './'` remains in `vite/config.prod.mjs` and the workflow uploads `dist`. |
| Site shows old version | Check the Actions run finished successfully and Pages source is set to GitHub Actions. |
| Audio missing in production | Check that `public/assets/audio/` is committed and included in `dist/`. |
