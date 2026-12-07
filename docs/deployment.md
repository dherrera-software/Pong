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

## 4. Security hardening (applied)

- **Content-Security-Policy** in `index.html` via `<meta http-equiv>` (GitHub Pages cannot set custom headers). Verified with `tests/security-csp.spec.ts`: no CSP violations, no external requests, Phaser renders normally.
- **`public/_headers`** is copied to `dist/` and is used automatically by **Cloudflare Pages** (`pnpm deploy:cf`). It adds `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, `Cross-Origin-Opener-Policy` and `frame-ancestors 'none'` (headers that a `<meta>` CSP cannot set). GitHub Pages ignores this file.
- **Self-hosted font:** `Press Start 2P` lives in `public/fonts/` with `public/styles/fonts.css`; the Google Fonts links were removed, so the game makes no requests to third-party origins.
- **CI supply chain:** GitHub Actions are pinned by commit SHA and `contents: read` is the workflow-level permission (write permissions are scoped to the `deploy` job only). `persist-credentials: false` on checkout.
- **No build telemetry:** the Phaser `log.js` ping was removed; `dev`/`build` no longer contact third-party hosts.
- **Secret scan:** no credentials or API keys in the repository. Production ships no source maps.

Full report: [security-audit.md](security-audit.md).

## 5. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Workflow fails on install | Confirm `pnpm-lock.yaml` is committed and matches `packageManager` in `package.json`. |
| 404 on assets after deploy | Confirm `base: './'` remains in `vite/config.prod.mjs` and the workflow uploads `dist`. |
| Site shows old version | Check the Actions run finished successfully and Pages source is set to GitHub Actions. |
| Audio missing in production | Check that `public/assets/audio/` is committed and included in `dist/`. |
