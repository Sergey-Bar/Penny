# Free public demo

The public demo needs no domain and no server. It runs on Render's free web-service plan,
which gives it an `onrender.com` URL, and updates only when a release tag is pushed.

The release workflow builds one `linux/amd64` image per `vX.Y.Z` tag, pushes it to GitHub
Container Registry, and calls a Render deploy hook with that exact image tag. Preview
environments are disabled in `render.yaml`, so pull requests never deploy. The demo is
read-only and keeps its data on an ephemeral filesystem, so every release starts from a
fresh made-up household.

## Set up Render (one time)

1. Push this repository (with `render.yaml`) to GitHub, then push a release tag so the
   first image exists:

   ```bash
   git tag v1.2.3
   git push origin v1.2.3
   ```

   The release workflow pushes `ghcr.io/<owner>/penny:v1.2.3` and `:latest`. If you
   forked, change `sergey-bar` in `render.yaml` to your GitHub owner. Make the GHCR package
   public (package settings → Change visibility → Public). If you keep it private, add a
   GHCR credential in Render and set `image.creds` in `render.yaml`.

2. In Render: **New → Blueprint**, select this repository, and apply `render.yaml`. Choose
   the **Free** plan if Render asks. The service pulls the image and gets a URL like
   `https://penny-demo-wdzc.onrender.com`. The resource is named `penny-demo`, so Render
   adds a suffix when that hostname is already taken; if you want a different name, change
   `name` in `render.yaml`. The `onrender.com` hostname follows it and the app accepts it
   automatically through `RENDER_EXTERNAL_HOSTNAME`. Add a custom domain later only if you want one (also add it
   to `PENNY_ALLOWED_HOSTS`).

3. Open the Render service → **Settings → Deploy Hook**, copy the secret URL, and add it
   as the GitHub repository secret `RENDER_DEPLOY_HOOK_URL`.

From then on every `vX.Y.Z` tag builds the image and redeploys the demo automatically.
There is no per-commit or per-PR deployment.

## Retire the old Vercel project

The release workflow no longer deploys to Vercel. `vercel.json` still disables Vercel Git
deployments, so an old project cannot redeploy on every pull request. Once the Render demo
is live, delete the old Vercel project in its dashboard to stop it completely.

## Free-plan behavior

- The service spins down after 15 minutes without traffic and takes about a minute to wake.
- 750 free instance hours per workspace per month; spun-down time is not charged.
- The filesystem is ephemeral: a deploy, restart or spin-down resets the demo household.
  That is intended here.
- Free instances are not for real data or production traffic.

## Optional: self-hosted Docker

If you later want your own server, `compose.yml` and `deploy.sh` run the same read-only
demo behind a TLS reverse proxy. This path is manual; the release workflow uses Render.

```bash
git clone https://github.com/Sergey-Bar/Penny.git /opt/penny-demo
cd /opt/penny-demo
cp deploy/demo/.env.example deploy/demo/.env
editor deploy/demo/.env   # PENNY_ALLOWED_HOSTS=your.demo.host
git checkout v1.2.3
bash deploy/demo/deploy.sh v1.2.3
```

The script pulls the released image, recreates the container, waits for its health check,
and rolls back to the previous tag if the new one is not healthy. The compose file binds
to `127.0.0.1:41235`; put Caddy, nginx or Cloudflare Tunnel in front of it.
