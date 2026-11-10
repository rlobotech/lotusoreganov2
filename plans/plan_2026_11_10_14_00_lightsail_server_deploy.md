# Lightsail server and one-command deploy

Status: done (server live at https://lotusoregano.duckdns.org)

## Goal

Run the game on the user's AWS Lightsail instance so friends can play at an HTTPS address, and redeploy new versions with one command from the user's PC.

## What exists

- Lightsail instance: Ubuntu 24.04 LTS, $5 plan (512 MB RAM, 2 vCPU, 20 GB), São Paulo, static IP **54.232.41.126**, firewall open for 22, 80 and 443, SSH user `ubuntu`, key `rafael-lobo-key.pem` (currently in the project folder, git-ignored; to move to `~/.ssh/`).
- The API can serve the built web app (`WEB_DIST`) and has a `COOKIE_SECURE` override; the web calls it under `/api`.

## Decisions (from the user)

- **Address:** a free **DuckDNS** name pointing at the static IP, with automatic HTTPS from Caddy. (The user creates the name on duckdns.org; because the IP is static no token or update script is needed on the server.)
- **Deploy:** a **script on the PC**: build the web app locally, upload over SSH, restart. No GitHub access from the server.
- **Speed:** **TIME_SCALE=10** (test speed). The server refuses `TIME_SCALE` other than 1 when `NODE_ENV=production`, so the service runs with `NODE_ENV=development` plus `COOKIE_SECURE=true`, `ALLOWED_ORIGIN=https://<name>.duckdns.org` and `WEB_DIST`. Moving to real speed later means setting `NODE_ENV=production` and removing `TIME_SCALE`.
- **Who runs it:** Claude, over SSH with the user's key, showing each step.

## Design

- **Memory (512 MB):** a 2 GB swap file, a small Postgres config (`shared_buffers=64MB`, `max_connections=20`), Node capped with `--max-old-space-size=200`, no Docker, no builds on the server.
- **Software on the server:** Postgres 16 from Ubuntu packages, Node 24 (NodeSource or a tarball), pnpm, Caddy (reverse proxy and HTTPS), `ufw` firewall (22, 80, 443), unattended security upgrades.
- **App layout:** `/opt/lotus/` with `apps/server`, `packages/*`, `apps/web/dist`, a production `node_modules` (installed on the server with `pnpm install --prod --frozen-lockfile`, or uploaded), `.env` kept only on the server (`/opt/lotus/.env`, mode 600, never in git or uploaded by the script).
- **Database:** user `game` with a random password, database `game`; migrations run when the API starts (already does).
- **Service:** a `systemd` unit `lotus.service` running as a non-root user `lotus`, restart on failure, starts on boot, logs in `journalctl`.
- **Caddy:** `<name>.duckdns.org` proxies to `127.0.0.1:3000` (the API serves the game and `/api`); Postgres and port 3000 are not exposed.
- **Deploy script** (`scripts/deploy.sh` run from Git Bash): checks the working tree builds (`tsc`, web build), packs the server code, shared packages and `apps/web/dist` with `tar`, uploads with `scp`, unpacks into a new release folder, installs production dependencies, switches a `current` symlink, restarts `lotus.service` and checks `/api/health`. Keeps the last releases for rollback. Host and key come from `deploy.config` (git-ignored) so no secret or address is hard-coded.
- **Backups:** nightly `pg_dump` kept for 7 days in `/var/backups/lotus/`; Lightsail snapshots recommended on top.
- **Security:** SSH with key only (password login off), `ufw`, Postgres bound to localhost, the `.pem` out of the repo, no secrets in git.

## Phases

1. **Server base (done):** Ubuntu updated and rebooted, 2 GB swap (persistent, swappiness 20), `ufw` on (22/80/443), unattended security upgrades, system user `lotus` (home `/opt/lotus`), SSH password login and root login off. The key now lives in `~/.ssh/rafael-lobo-key.pem`.
2. **Database and runtime (done):** Postgres (tuned, user and database), Node and pnpm.
3. **Web proxy and name (done, lotusoregano.duckdns.org):** user creates the DuckDNS name; Caddy for HTTPS.
4. **App service (done):** `.env` on the server, `systemd` unit, first upload by hand, check the game over HTTPS (health, register with an invite code, play).
5. **Deploy script (done: `scripts/deploy.sh`, `--rollback`, `--skip-checks`):** `scripts/deploy.sh`, `deploy.config.example`, releases and rollback, a test deploy.
6. **Backups, docs and a live pass (done; the registration and play-through is left to the user, since I do not create accounts on the live site):** nightly dump, README "Deploying to Lightsail" (commands, how to redeploy, logs, restore, change speed), full live pass from the public address.

## Open points settled while building

- Node is installed from NodeSource (version matching the project's `engines`, Node 24+), pnpm from `corepack` or `npm i -g pnpm`.
- The invite codes are created on the server with the same `invite:create` script.
- Existing local saves are not copied; the server starts with an empty database.

## Risks

- 512 MB is tight; swap prevents out-of-memory kills but is slow if the game uses it heavily. Upgrade path: snapshot, then create a $12 instance from it.
- DuckDNS is a free service; if it is down the name does not resolve (the IP still works over HTTP only). A real domain avoids this later.
