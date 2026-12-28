# Installing and running Penny

The quick start is in the [README](../README.en.md). This page has every option and the details.

## Requirements

- **Windows 10/11, Linux x64 or Ubuntu 22+** (with systemd). **macOS 13+** runs from source or Docker
  until the unsigned thin installer is signed/notarized and passes a real-Mac smoke.
- **Node.js 22+**, only when installing from source
- To build the desktop app from source (optional): `npm run desktop:build`. The thin installer needs no Node.js.
- Bank accounts with **2FA disabled** for automatic sync (One Zero is the exception). Without that, use statement files.

## Desktop app (Windows supported)

Download, install, open. No Node.js, no terminal. Bank sync uses the Chrome or Edge you already have.

| System                                | File in the [latest release](https://github.com/Sergey-Bar/Penny/releases/latest) | First launch                                                                                                                      |
| ------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Windows 10/11                         | `Penny-<version>-installer-win32-x64.exe`                                         | If SmartScreen warns about an unsigned app: **More info → Run anyway**                                                            |
| Linux x64                             | `Penny-<version>-installer-linux-x64.tar.gz`                                      | `tar -xzf Penny-<version>-installer-linux-x64.tar.gz`, then run `./penny-installer`; it creates the launcher and `.desktop` entry |
| Mac with Apple silicon (M1 and newer) | `Penny-<version>-installer-darwin-arm64.tar.gz`                                   | **Unverified.** Extract and run; use source or Docker until signing/notarization and a real-Mac smoke pass                        |
| Mac with Intel                        | `Penny-<version>-installer-darwin-x64.tar.gz`                                     | Same; published for testing only, not as the supported installer                                                                  |

The thin installer is the only installer asset published. It contains no Electron, Node or PostgreSQL:
it installs the launcher, and on first start the launcher downloads the signed component manifest
(`runtime`, `desktop`, `server`, `postgres`) for that platform/architecture. The old full NSIS
installer and DMG files are no longer published. The macOS thin installer is built unsigned and is
not notarized; do not treat it as a supported release until signing and a real-Mac smoke pass.

### Verify what you downloaded

Each release publishes `SHA256SUMS.txt` and a detached signature `SHA256SUMS.txt.sig`. The launcher
installs an update only when the signed `update-manifest.json` matches the release key.

- Windows (PowerShell): `Get-FileHash .\Penny-<version>-installer-win32-x64.exe -Algorithm SHA256`, then compare
  it with the matching line in `SHA256SUMS.txt`.
- macOS / Linux: `sha256sum Penny-<version>-installer-<platform>-<arch>.tar.gz`, then compare it the same way.

The Windows and Linux installers are unsigned (no Authenticode certificate) and the macOS thin
installers are unsigned and not notarized. SmartScreen or Gatekeeper may warn; that is a known limit,
not something a checksum hides. Penny is not a licensed financial service and nothing in it is
financial advice.

Data lives in `%APPDATA%\Penny\data` (Windows) or `~/Library/Application Support/Penny/data` (Mac).
The desktop app runs the v3 runtime with its own bundled PostgreSQL 17 cluster under that data folder.
The desktop app updates itself and asks to restart on Windows, Linux and macOS. On Docker rerun the
same command. The macOS installer is unsigned until signing/notarization and a real-Mac smoke pass.
Your data stays.

## Docker

Runs Penny, its scrapers and Chromium in a container, isolated from your machine. Works on Windows, Mac and Linux with [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine on Linux).

```bash
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/Sergey-Bar/Penny/main/install-docker.sh | bash
```

```powershell
# Windows (PowerShell)
irm https://raw.githubusercontent.com/Sergey-Bar/Penny/main/install-docker.ps1 | iex
```

The installer checks that Docker is installed and running (on Windows it offers to install Docker Desktop with winget, on a Mac with Homebrew), downloads the newest release into `~/Penny` (`PENNY_DIR` to change), builds, starts and opens `http://127.0.0.1:41234`.

**Update:** run the same command again. If a newer release exists it offers to update; otherwise it just starts Penny. An update backs up the database and key, builds the new version (the test suite runs during the build; if it fails, no image is produced), switches, and rolls back to the previous image if the new one isn't healthy.

From inside the Penny folder you can also run the scripts directly:

|                              | macOS / Linux              | Windows                     |
| ---------------------------- | -------------------------- | --------------------------- |
| Start                        | `scripts/docker/start.sh`  | `scripts\docker\start.bat`  |
| Update to the newest release | `scripts/docker/update.sh` | `scripts\docker\update.bat` |

or plain `docker compose up -d --build`.

- Published on `127.0.0.1` only. The database and encryption key live in the `penny-data` volume and survive updates. Backups taken before an update are in the volume under `/data/backups` (newest five kept).
- Settings go in `.env` (copy `.env.example`).
- Penny shows a banner (and a Telegram message, if set up) when a newer release exists. Nothing is installed automatically; `PENNY_UPDATE_CHECK=0` turns the check off.
- The optional usage count sends one heartbeat per install per day after a one-time notice. `PENNY_USAGE_STATS_URL` is empty in local builds (the feature is unavailable); `PENNY_USAGE_STATS=0` is a hard kill. See [security.md](security.md#12c-pseudonymous-usage-count).
- **Statement files:** drop exports into `imports/` next to `docker-compose.yml`.
- **Ollama on the host:** set `PENNY_ALLOW_REMOTE_OLLAMA=1` and use `http://host.docker.internal:11434`.
- **Egress allowlist (optional):** `docker compose -f docker-compose.yml -f docker/egress/compose.yml up -d --build` lets the container reach only the hosts in `docker/egress/allowlist.txt`. See [security.md](security.md#12a-docker-egress-allowlist-optional-off-by-default).
- **Personal cloud (optional):** deploy your own Vercel + Neon database with `npm run cloud:setup`
  and follow [the cloud guide](cloud.md) (Hebrew: [he/cloud.md](he/cloud.md)). Cloud has no hosted
  service and stores uploads in PostgreSQL.
- **Runtime flavors:** the default Docker image and compose file remain v2.2 (SQLite). The v3 PostgreSQL
  stack is the separate `deploy/v3/docker-compose.yml` (`migrate` + `bootstrap` + `app`, healthcheck on
  `/api/health/ready`); see [v3 fresh install](v3/fresh-install.md). Source runs v2.2 unless `PENNY_V3=1`.
  Self-host defaults to v2.2; `scripts/self-host/install.sh --backend v3` wires the PostgreSQL stack and
  keeps `PENNY_BACKEND_V2=off` as the rollback flag (rerun with `--backend v2` to return).
- **Phone/LAN and PWA:** Docker publishes on `127.0.0.1` by default. The in-app LAN toggle does not
  change Docker's published port; set `PENNY_BIND_IP=0.0.0.0` (and keep the app lock on) only for
  deliberate LAN access. Installing the PWA, its offline shell and push notifications require HTTPS
  (localhost, Tailscale Serve or Cloudflare Tunnel); plain HTTP on the home network shows an explanation
  instead of an install button.
- **Backups:** v2.2 backups are encrypted `.pennybak` files. v3 backups from `/v3/data` are
  passphrase-encrypted `.pennyv3` files stored in `data/backups/v3`; the formats are not interchangeable.

## Always-on home server with Tailscale

For a phone that reaches Penny while your personal computer is off, run Penny on a Linux machine that
stays on, encrypt the whole disk with LUKS, and publish it only inside your Tailscale tailnet. There is
no domain and no public port.

```bash
git clone --branch vX.Y.Z https://github.com/Sergey-Bar/Penny.git Penny
cd Penny
sudo bash scripts/self-host/install.sh --version vX.Y.Z \
  --host penny.tailnet-name.ts.net --users you@example.com,partner@example.com
```

The script checks LUKS, installs/starts Docker and Tailscale, writes `.env` with mode `600`, builds,
waits for health, configures `tailscale serve`, and installs daily backup and verify timers. It never
deletes data, `.env`, `backups` or `imports`, and refuses an unencrypted disk unless
`--allow-unencrypted` is passed.

Then use an SSH tunnel (`ssh -L 41234:127.0.0.1:41234 user@server`) for the first visit, restore a
`.pennybak`, turn on the app lock, and register a passkey on the Tailscale hostname. A phone in the
tailnet opens `https://<host>.ts.net`; a user outside the allowlist gets 403.

See [self-host-remote.md](self-host-remote.md) for LUKS/TPM, the Tailscale ACL, migration from the old
computer, real-backup verification, rclone retention, updates and rollback. Use Serve only: Funnel,
port forwarding and a public DNS record are refused.

## From source

```bash
git clone https://github.com/Sergey-Bar/Penny.git
cd Penny
npm install
npm run setup
```

For developers, or if you want an always-on service. `npm run setup` builds the app, installs the always-on service (LaunchAgent on macOS, systemd on Linux, Task Scheduler on Windows), and opens the app. On Windows it also adds `127.0.0.1 penny.localhost` to your hosts file, the only step that asks for Administrator.

Then open **`http://penny.localhost:41234`** and bookmark it.

On Windows, `scripts\start-from-source.bat` builds when needed and runs the app in a window instead of a service.

### Everyday commands

| What you want                         | Run                                                          |
| ------------------------------------- | ------------------------------------------------------------ |
| Use the app                           | Open `http://penny.localhost:41234`                          |
| Develop with hot reload               | `npm run dev` → `http://127.0.0.1:3000`                      |
| Apply your edits to the always-on app | `npm run service:reload`                                     |
| Run the tests                         | `npx vitest run` (unit) · `npx playwright test` (end to end) |
| Connect an AI agent                   | `npm run mcp` → [mcp.md](mcp.md)                             |
| Type-check and lint                   | `npx tsc --noEmit` · `npm run lint`                          |

### Service commands

| Command                           | What it does                                                 |
| --------------------------------- | ------------------------------------------------------------ |
| `npm run service:status`          | Running? Bound to loopback?                                  |
| `npm run service:start` / `:stop` | Start or stop now                                            |
| `npm run service:reload`          | Rebuild and restart                                          |
| `npm run service:logs`            | Tail server logs                                             |
| `npm run service:open`            | Open the app in your browser                                 |
| `npm run service:uninstall`       | Remove auto-start and the hosts entry. `data/` is untouched. |

### Uninstall

```bash
npm run uninstall
```

Stops and removes the service, removes the hosts entry on Windows, and removes earlier desktop-app installs if any are left.

**Kept on purpose:** `data/` (your transactions, budgets and encryption key) and the repository itself. To remove everything: `rm -rf data/ && cd .. && rm -rf Penny/`.

## Demo mode

Want to see Penny without connecting a bank? `npm run demo` creates a made-up household in its own temporary folder (`penny-demo-data` in the system temp directory) and starts the app on it: two bank accounts, two cards, an open-banking connection, three connected investment houses, five months of transactions, budgets, goals, assets, insurance and planned expenses. Every connection screen looks connected, but nothing leaves the computer: sync, bank connection tests, AI, Telegram and the update check are all blocked with the same message. Your own `data/penny.db` is never opened.

The demo is kept between runs so you can change things and try them. `npm run dev:demo` starts it again, and `npm run demo:reset` deletes it and starts over. For a demo that only browses (`npm run demo:readonly`), every write is refused and the seeded household stays as it is.

## Free public demo

The demo needs no domain and no server. `render.yaml` deploys the read-only app on Render's free plan, which gives it an `onrender.com` URL. The release workflow builds an image from every `vX.Y.Z` tag, pushes it to GitHub Container Registry, and triggers a Render deploy hook with that exact tag. Preview environments are disabled, so pull requests never deploy and never use the free tier.

Set up Render once: push a release tag so the image exists, make the GHCR package public, create a Render Blueprint from this repository (the service is named `penny-demo`, so Render assigns a free `penny-demo-<suffix>.onrender.com` hostname; the current demo is at `https://penny-demo-wdzc.onrender.com`), then add the service's deploy hook as the `RENDER_DEPLOY_HOOK_URL` repository secret. The app accepts the Render-provided hostname automatically. The free service spins down after 15 minutes without traffic, and its ephemeral filesystem starts each release from a fresh made-up household; `PENNY_DEMO_READONLY=1` refuses every write, and nothing reaches a bank, an AI provider or Telegram. Full steps: [deploy/demo/README.md](../deploy/demo/README.md). Not for real data.

## Where your data lives

- `data/penny.db`: transactions, categories, budgets, profiles, settings
- `data/.encryption-key`: the 32-byte AES key, mode `0600`
- `data/*.bak` and `data/backups/`: automatic backups taken before migrations, before a restore, and before every schema change
- `data/backups/*.pennybak`: encrypted backups you create yourself (Settings → Data → Backup and restore, or `npm run backup`)
- Service logs: `~/Library/Logs/Penny/` (macOS), `~/.local/state/penny/log/` (Linux)

(`data/` is the folder for a source install, `PENNY_DATA_DIR` if set; see the desktop and Docker sections above for theirs.)

Back up `data/` like any folder. To move to a new machine, copy `data/` over and run `npm run service:install`.

One backup file holds the database and the bank encryption key, encrypted with a password you choose (AES-256-GCM with scrypt). A restore checks the password and the file's contents before touching anything, keeps a copy of the current database in `backups`, and asks for explicit confirmation.

## Troubleshooting

- **Port 41234 in use:** `netstat -ano | findstr :41234` (Windows) or `lsof -nP -iTCP:41234 -sTCP:LISTEN`. Stop the other process and start again.
- **`penny.localhost` doesn't resolve on Windows:** re-run setup from an elevated terminal, or use `http://127.0.0.1:41234`, which always works.
- **Linux: "systemd user instance not available":** `loginctl enable-linger $USER`.
- **A bank sync fails with a Cloudflare page:** try `PENNY_DISABLE_CHROMIUM_SANDBOX=1`, or import that month's statement file.
- **Docker: "Docker is not running":** start Docker Desktop (on Linux, `sudo systemctl start docker` and make sure you are in the `docker` group), then run the command again.
- **Something looks stale after an update:** hard-refresh the page (Ctrl+F5).

## Thin installer and components (2026-12)

The desktop download is now a thin native launcher and installer. Release assets include a signed
`update-manifest.json` and `.sig` plus four signed components per platform/architecture:

| Component  | Content                                                   | Updated when         |
| ---------- | --------------------------------------------------------- | -------------------- |
| `runtime`  | Electron binaries                                         | Electron changes     |
| `desktop`  | desktop shell (`desktop/*.cjs`, icons, i18n)              | shell changes        |
| `server`   | Next.js standalone server, migrations and runtime modules | almost every release |
| `postgres` | PostgreSQL 17 for that platform/arch                      | rarely               |

The launcher checks the latest GitHub release only while Penny is open, interactive, unlocked and
the update setting is enabled; it downloads into the user's data cache, verifies every SHA-256 and
size against the signed manifest before extraction, stages the component set, and switches
`state.json` atomically. If a new set fails to start before reporting ready, the launcher rolls back
to the previous set; if the new set already applied a database schema that the previous set cannot
read, automatic rollback is refused and Penny points to the pre-update database backup instead of
downloading anything destructive. The existing data location (`%APPDATA%\Penny\data`,
`~/Library/Application Support/Penny/data` or the Linux data folder) is left in place; nothing is
migrated or deleted by the installer. `PENNY_DATA_DIR`, `PENNY_SERVER_DIR`, `PENNY_POSTGRES_DIR`,
`PENNY_DESKTOP_VERSION` and the loopback control endpoint (`PENNY_LAUNCHER_CONTROL` /
`PENNY_LAUNCHER_TOKEN`) are the only runtime inputs the launcher passes to the shell.

Only the thin installer per platform is published; the old `Penny-Setup-<version>.exe`, DMG and
standalone launcher assets were deleted from previous releases. Users upgrading from a pre-thin
version must download and run the new thin installer manually; the old installed shell no longer
receives automatic updates. The Windows and Linux installers are still unsigned, so SmartScreen
warns; manifest signing protects the components they download, not the installer binary itself.
macOS is not promoted as a supported installer until Developer ID signing and notarization exist.
`SHA256SUMS.txt` and `SHA256SUMS.txt.sig` cover every published asset, including the manifest.
