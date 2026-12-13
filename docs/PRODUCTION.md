# Production

How entrasave.com is actually hosted and released. For a fresh install on
Windows Server/IIS instead, see [WINDOWS_SERVER_SETUP.md](WINDOWS_SERVER_SETUP.md).

## Layout

```text
Browser
  -> Cloudflare (DNS proxy, TLS)
  -> Ubuntu server, ports 80/443 open to Cloudflare IP ranges only (ufw)
  -> nginx site "entrasave"            deploy/nginx/entrasave.conf
       /api/*  -> 127.0.0.1:4001        pm2 app "entrasave" (Express API, tsx)
       /*      -> /var/www/entrasave/client/dist   (static client build)
  -> SQL Server on the same host
```

| What | Where |
|---|---|
| SSH | host alias `bbrrelay` in your `~/.ssh/config` (user `ubuntu`, passwordless sudo) |
| Code | `/var/www/entrasave`, a git checkout of `main` |
| API process | pm2 app `entrasave`, cwd `server/`, runs `npm start`, listens on 4001 (blocked by ufw; reached only through nginx) |
| API config | `server/.env` on the server (never in git) |
| Client build | `client/dist`, plus `client/dist-prev` (previous build, for rollback) |
| nginx site | `/etc/nginx/sites-available/entrasave`, enabled by symlink; TLS by Certbot |
| Release log | `/var/www/entrasave/.release-history` |
| Database backups | `~/backup_all_databases.py` writes `.bak` files to `~/db-backups`. **Not scheduled.** Run it before any release with migrations. |

The server also hosts other applications (their own pm2 apps and nginx sites).
Only ever touch the `entrasave` pm2 app and the `entrasave` nginx site. Reload
nginx (`sudo systemctl reload nginx`), never restart or stop it.

## Releasing

In Claude Code, type `/release` (see `.claude/skills/release/SKILL.md`). It runs
the local checks, shows what will ship, runs the release script and verifies the
live site.

By hand, from a local checkout whose `main` is pushed:

```bash
ssh bbrrelay 'bash -s' < scripts/release.sh               # release origin/main
ssh bbrrelay 'FORCE=1 bash -s' < scripts/release.sh       # reinstall, rebuild and restart anyway
ssh bbrrelay 'bash -s -- rollback' < scripts/release.sh   # undo the last release
```

[scripts/release.sh](../scripts/release.sh) runs on the server and:

1. fast-forwards the checkout to `origin/main` (refusing if tracked files were
   edited on the server, apart from npm's `package-lock.json` rewrites);
2. runs `npm run install:all` only when a `package.json` or lockfile changed;
3. runs `prisma migrate deploy` and `prisma generate` only when `server/prisma/`
   changed;
4. builds the client, including the prerendered public pages, into
   `client/dist-next`, then swaps it in as `client/dist`;
5. restarts the pm2 app only when `server/` changed, and waits for `/health`;
6. checks every public page, the app shell, `sitemap.xml`, `robots.txt` and the
   API through the local nginx with the real certificate.

Rollback restores `client/dist-prev` and the previous commit and restarts the
API if server code differed. It does not reverse database migrations.

## Operating

```bash
ssh bbrrelay 'pm2 describe entrasave'                     # status, restarts, uptime
ssh bbrrelay 'pm2 logs entrasave --lines 100 --nostream'  # API logs
ssh bbrrelay 'curl -s http://127.0.0.1:4001/health'       # API health
ssh bbrrelay 'cat /var/www/entrasave/.release-history'    # what was released when
```

Changing the nginx site: edit [deploy/nginx/entrasave.conf](../deploy/nginx/entrasave.conf)
in the repo first, then copy it to `/etc/nginx/sites-available/entrasave` on the
server (keep a dated backup of the old file), and run
`sudo nginx -t && sudo systemctl reload nginx`.

The nginx site depends on files the client build writes: `privacy.html` and the
other prerendered pages are served at clean URLs (`/privacy`), and every other
route falls back to `app.html`, the empty `noindex` app shell.
