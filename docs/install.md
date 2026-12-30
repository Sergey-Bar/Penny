# Installing and running Penny

The quick start is in the [README](../README.en.md). This page has every option and the details.

## Requirements

- **Windows 10/11 x64 or Linux x64** (Ubuntu 22+ with systemd) for the desktop thin installer.
- macOS is **not supported** for the thin installer; use Docker or the source install there.
- **Node.js 22+**, only when installing from source
- To build the desktop app from source (optional): `npm run desktop:build`. The thin installer needs no Node.js.
- Bank accounts with **2FA disabled** for automatic sync (One Zero is the exception). Without that, use statement files.

## Desktop app (Windows 10/11 x64 and Linux x64)

Download, install, open. No Node.js, no terminal. Bank sync uses the Chrome or Edge you already have.

The one permanent thin installer lives at a single canonical download location: the fixed,
non-latest [`installer-v1` release page](https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1).
It contains the three platform files, `SHA256SUMS.txt`, `SHA256SUMS.txt.sig` and the SBOM.

| System | File in `installer-v1` | First launch |
| --- | --- | --- |
| Windows 10/11 x64 | `Penny-Installer-win32-x64.exe` | If SmartScreen warns about an unsigned app: **More info → Run anyway** |
| Linux x64 (Debian/Ubuntu) | `Penny-Installer-linux-x64.deb` | Install with your package manager; the package is unsigned, so verify its SHA-256 first |
| Linux x64 (archive) | `Penny-Installer-linux-x64.tar.gz` | `tar -xzf Penny-Installer-linux-x64.tar.gz`, then run `./penny-installer` |

The installer is built once from the GA tag and frozen: later application releases publish only
components, `update-manifest.json`, signatures, checksums and SBOM, never an installer. It cannot be
rebuilt without an explicit owner policy exception. The installer is unsigned and always reads the
latest signed `update-manifest.json` at run time, then downloads, verifies and stages the changing
components (`runtime`, `desktop`, `server`, `postgres`, `launcher`) for that platform. It does not
block on `minLauncher`; the installed launcher enforces `minLauncher` and, when a newer launcher is
required, directs the user back to the same canonical `installer-v1` page. Re-running the installer
verifies the latest release and re-downloads/re-extracts components to repair missing or damaged
files. It never deletes the installer file and never deletes or moves user data.

The `.deb` is a bootstrap package only (`penny-installer`). `apt remove penny-installer` removes only
the bootstrap; uninstall the app through "Uninstall Penny" or Settings, which remains usable after
the bootstrap is removed.

Where files go:

- Windows app: `%LOCALAPPDATA%\Programs\Penny`; data: `%APPDATA%\Penny\data`
- Linux app: `~/.local/lib/penny`; data: `~/.local/share/Penny/data`
- Launcher state: `state.json` in the app folder (active and previous versions, components). Staging
  lives beside it and the download cache is removed after a successful install.
- An earlier experimental Linux install under `~/.local/share/Penny` has its app folders moved to the
  new root; its `data/` folder is never touched.

### Verify what you downloaded

The fixed `installer-v1` release publishes `SHA256SUMS.txt` and `SHA256SUMS.txt.sig` covering the
three installers and the SBOM. Each application release publishes `update-manifest.json` +
`update-manifest.json.sig` and its own signed `SHA256SUMS.txt` for components. The launcher verifies
the manifest signature with the release Ed25519 key and verifies every component's SHA-256 and size
before extraction.

- Windows (PowerShell): `Get-FileHash .\Penny-Installer-win32-x64.exe -Algorithm SHA256`, then compare
  with the matching line in `SHA256SUMS.txt` from the same `installer-v1` release page.
- Linux: `sha256sum Penny-Installer-linux-x64.deb` (or `.tar.gz`), then compare the same way.

The Windows and Linux installers are unsigned (no code-signing certificate, no signed .deb). SmartScreen may
warn; that is a known limit, not something a checksum hides. Penny is not a licensed financial
service and nothing in it is financial advice.

The desktop app updates itself and asks to restart on Windows 10/11 and Linux x64. It downloads only
changed components, verifies them, stages a new version and promotes it only after the shell reports
`/api/health/ready`, window load and the matching version. A failure before that rolls back to the
previous version. If the new version changed the database schema (or started migrations with a new
schema), automatic rollback is refused and the launcher points to the verified pre-migration backup
instead. Before any upgrade that may run a migration, the shell takes and verifies a PostgreSQL
backup fail-closed; if the backup fails, the app does not start and the previous version stays. On
Docker rerun the same command. Your data stays.

### Updating the launcher itself

The launcher is also a signed component (`launcher`). When its `sha256` changes, the launcher
downloads it, verifies it, stages it outside the install root and swaps it only after the app closes;
if the new launcher fails to start, the previous binary is restored. `minLauncher` in the manifest
stops an old launcher from applying a release it cannot handle and tells the user to run the
permanent thin installer from the canonical `installer-v1` page. `PENNY_MIN_LAUNCHER` overrides it
for release tooling.

### Uninstalling

- Windows: Settings → Apps → Penny → Uninstall, or `penny-launcher.exe --uninstall`. The uninstaller
  stops Penny and its embedded PostgreSQL, removes shortcuts, the Apps entry and the app folder, and
  keeps `%APPDATA%\Penny\data` unless `--delete-data` is passed.
- Linux: the **Uninstall Penny** desktop entry or `~/.local/lib/penny/penny-launcher --uninstall`.
  The same data rules apply (`--delete-data` requires explicit confirmation and a validated path).
- Silent/scripted: `--silent` / `/S`, `--yes`, `--delete-data`; the installer logs to
  `%TEMP%\Penny-installer.log` and returns exit code 0 on success, 1 on error, 2 on cancel.
  Deleting data is explicit opt-in: `--delete-data` is rejected without `--yes`, and `--silent`
  alone never implies deletion. The uninstaller validates the recorded ownership marker, refuses
  symlinks/overlapping roots, stops owned processes gracefully before deleting, and preserves unknown
  files. Custom `--install-dir` locations are persisted to the install marker, registry
  `UninstallString` and Linux desktop entries so uninstall and updates target the chosen path.

## Docker

Runs Penny, its scrapers and Chromium in a container, isolated from your machine. Works on Windows, Linux and macOS with [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine on Linux).

```bash
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/Sergey-Bar/Penny/main/install-docker.sh | bash
```

```powershell
# Windows (PowerShell)
irm https://raw.githubusercontent.com/Sergey-Bar/Penny/main/install-docker.ps1 | iex
```

The installer checks that Docker is installed and running (on Windows it offers to install Docker Desktop with winget, on macOS with Homebrew), downloads the newest release into `~/Penny` (`PENNY_DIR` to change), builds, starts and opens `http://127.0.0.1:41234`.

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

For developers, or if you want an always-on service. `npm run setup` builds the app, installs the always-on service (systemd on Linux, Task Scheduler on Windows), and opens the app. On Windows it also adds `127.0.0.1 penny.localhost` to your hosts file, the only step that asks for Administrator.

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
- Service logs: `~/.local/state/penny/log/` (Linux)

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

The desktop download is a thin native launcher and installer. Release assets include a signed
`update-manifest.json` + `.sig`, a signed `SHA256SUMS.txt` + `.sig`, and five components per
published platform (Windows x64 and Linux x64 only):

| Component  | Content | Updated when |
| --- | --- | --- |
| `runtime` | Electron binaries | Electron changes |
| `desktop` | desktop shell (`desktop/*.cjs`, icons, i18n) | shell changes |
| `server` | Next.js standalone server, migrations and runtime modules | almost every release |
| `postgres` | PostgreSQL 17 for that platform/arch | rarely |
| `launcher` | the signed `penny-launcher` binary | launcher changes |

The launcher checks the signed manifest at `releases/latest/download/update-manifest.json` (never
the GitHub API) and only while Penny is open, interactive, unlocked and the update setting is
enabled; the Settings **Check for updates** button asks the launcher directly and works even when
automatic checks are off. Downloads support resume (HTTP Range + If-Range), bounded retry and byte
progress, and preflight free disk space before starting. The launcher rejects a missing required
component, wrong platform/arch and downgrades of a newer installed version; reinstall only repairs
or updates with approval. Every SHA-256 and size is verified before extraction; the version is
staged and `state.json` records `pending` atomically without changing the active version. Only a
ready signal promotes it. A single-instance lock prevents two launchers from modifying state,
staging or the binary.

Database safety: the shell reports `migrationStarted` before spawning the server and `ready` after
`/api/health/ready` and window load; neither depends on the lock screen. Failure before ready rolls
back the previous version. Failure after a schema change (`dbSchema.max` increased) never rolls back
automatically; recovery uses the verified pre-migration backup. Nothing in user data is migrated or
deleted by the installer. `PENNY_DATA_DIR`, `PENNY_SERVER_DIR`, `PENNY_POSTGRES_DIR`,
`PENNY_DESKTOP_VERSION`, `PENNY_INSTALL_DIR` and the loopback control endpoint
(`PENNY_LAUNCHER_CONTROL` / `PENNY_LAUNCHER_TOKEN`) are the only runtime inputs.

Only the thin installers are published (Windows `.exe`, Linux `.deb` and `.tar.gz`) under stable
version-free names; macOS and arm64 are not published, and legacy NSIS, DMG and installer download
links are gone. Users upgrading from a pre-thin version must download and run the thin installer
manually. The installer remains unsigned (no code-signing certificate, no signed .deb); manifest signing
protects the components it downloads, not the installer binary itself. The website, README, FAQ,
guides and docs list Windows 10/11 x64 and Linux x64 as supported desktop targets and point macOS
users to Docker or source. `SHA256SUMS.txt` covers every published asset, including the manifest,
components and launcher.