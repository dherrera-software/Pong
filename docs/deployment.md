# Deployment Guide — Pong (Cloudflare Pages)

Pong is a fully static Vite + Phaser game. It is built and hosted by **Cloudflare Pages** directly from Git; there is no GitHub Actions workflow and no backend/Worker for this project.

---

## 1. Connect the repository in Cloudflare Pages

1. Open [Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Authorize your GitHub account and select the **Pong** repository.
3. Select the production branch: `main`.
4. Configure the build settings:

   | Setting | Value |
   | --- | --- |
   | Framework preset | Vite (or *None*) |
   | Root directory | `/` (repository root) |
   | Build command | `pnpm install --frozen-lockfile && pnpm run build-nolog` |
   | Build output directory | `dist` |
   | Node version | `22` (set the environment variable `NODE_VERSION=22`) |

5. Click **Save and Deploy**. Every push to `main` triggers a new build automatically.

The production URL will be `https://<project-name>.pages.dev` (this repo documents it as `https://pong.pages.dev/`). If Cloudflare assigns a different name, update the demo link in `README.md`.

---

## 2. Environment variables

Pong needs **no `VITE_...` variables**: the game has no API calls and all assets (audio, images, fonts) are bundled from `public/`.

Optional build configuration in **Settings → Environment variables**:

| Name | Value | Purpose |
| --- | --- | --- |
| `NODE_VERSION` | `22` | Match the version used for local builds |

The production Vite config (`vite/config.prod.mjs`) uses `base: './'`, so relative asset URLs work on a `pages.dev` subdomain, a custom domain, or a subpath.

---

## 3. Manual deployment with Wrangler (optional)

Useful if you want to publish a build without pushing to Git:

```bash
pnpm install --frozen-lockfile
pnpm run build-nolog
pnpm deploy:cf
```

`deploy:cf` runs `npx wrangler pages deploy dist`. If Wrangler asks for a project name, use the same one created in the Dashboard (or run `npx wrangler pages deploy dist --project-name <name>`).

---

## 4. Custom domain (optional)

1. In the Pages project, open **Custom domains** → **Set up a custom domain**.
2. Enter your domain and follow the DNS instructions shown by Cloudflare.
3. No application changes are needed because assets use relative URLs.

---

## 5. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Build fails with a pnpm error | Check the build logs and confirm `pnpm-lock.yaml` is committed. You can pin the version with `PNPM_VERSION=10.31.0` in the environment variables. |
| 404 on assets after deploy | Confirm the output directory is `dist` and that `base: './'` remains in `vite/config.prod.mjs`. |
| Audio missing in production | Check that `public/assets/audio/` is committed and included in `dist/`. |
| Build works locally but not in Pages | Compare `NODE_VERSION` (22) and pnpm version with your local environment. |
