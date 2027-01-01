---
name: release
description: Release the current origin/main of EntraSave to production (entrasave.com on the bbrrelay server) — code review, preflight checks, show what ships, deploy over SSH with scripts/release.sh, verify. Also handles "rollback".
disable-model-invocation: true
argument-hint: "[rollback]"
---

# Release EntraSave to production

Production is the Ubuntu server reached with `ssh bbrrelay` (host alias in
`~/.ssh/config`). Layout and recovery steps: [docs/PRODUCTION.md](../../../docs/PRODUCTION.md).
The server-side work is all in [scripts/release.sh](../../../scripts/release.sh); this
skill is the checklist around it. Run every command from the repository root.

If the argument is `rollback`, skip to **Rollback**.

## 1. Review

Review everything that is not on production yet, before any other step.

1. Get the live commit: `ssh bbrrelay 'git -C /var/www/entrasave rev-parse HEAD'`.
2. Run the `code-review` skill (Skill tool) on `<live commit>...HEAD`, plus any
   uncommitted changes meant for this release. Let it use its default level; use
   `max` or `ultra` only when the user asks.
3. If it finds a correctness, security or data-loss problem, stop: show the
   findings and do not release until they are fixed or the user accepts them. List
   minor findings in the final report and carry on.
4. Any change made after the review, fixes included, is reviewed again before it
   ships.

If nothing is waiting to ship, skip the review.

## 2. Preflight (local)

1. `git status --short` and `git branch --show-current`. Releases ship `origin/main`
   only. If there are uncommitted or unpushed changes, stop and tell the user what
   would be left out; do not commit or push on your own unless they ask.
2. `git fetch origin` and confirm local `main` equals `origin/main`.
3. Run the completion checks from AGENTS.md: `npm run typecheck`, `npm run lint`,
   `npm run build`. Stop on any failure.

## 3. Show what will ship

```bash
ssh bbrrelay 'cd /var/www/entrasave && git fetch -q origin main && echo "server at $(git rev-parse --short HEAD)" && git log --oneline HEAD..origin/main && git diff --stat HEAD origin/main -- server/prisma'
```

- No commits listed: tell the user production is already current and stop
  (unless they asked for a forced rebuild, then use `FORCE=1` below).
- Any change under `server/prisma/migrations`: list the migrations and **ask the user
  to confirm before continuing**. Migrations run against the live database and are
  not undone by rollback. Backups are not scheduled: tell the user when the last
  EntraSave backup was taken (`ssh bbrrelay 'ls -t ~/db-backups | grep EntraSave | head -1'`)
  and recommend taking one first. The server has `~/backup_all_databases.py` for
  that; it may prompt for credentials, so let the user run it or confirm how.

## 4. Release

```bash
ssh bbrrelay 'bash -s' < scripts/release.sh
```

(`ssh bbrrelay 'FORCE=1 bash -s' < scripts/release.sh` to reinstall dependencies,
rebuild and restart even when the server is already current.)

The script fast-forwards the server checkout, installs dependencies and applies
migrations only when they changed, builds the client into `client/dist-next`,
swaps it in, restarts the pm2 app `entrasave` only when `server/` changed, then
smoke-tests the pages through the local nginx. It prints `RELEASE FAILED: …` and
exits non-zero on any problem; report that output verbatim and suggest rollback if
the new build is already live.

## 5. Verify through Cloudflare

```bash
for p in / /privacy /dashboard /sitemap.xml; do curl -s -o /dev/null -w "%{http_code} $p\n" "https://entrasave.com$p"; done
curl -s https://entrasave.com/privacy | grep -o '<title>[^<]*</title>'
curl -s https://entrasave.com/api/auth/providers
```

Expect 200s, the Privacy Policy title and `"ok":true`. Then report: the commit range
released, whether the API restarted, migrations applied (if any), and the smoke-test
results.

## Rollback

Only when the user asks, or after a failed release with their agreement:

```bash
ssh bbrrelay 'bash -s -- rollback' < scripts/release.sh
```

This restores the previous client build and code and restarts the API if server
code differed. It does **not** reverse database migrations; say so if the rolled-back
release included any.
