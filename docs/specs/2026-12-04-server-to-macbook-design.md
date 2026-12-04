# Move the live server to the MacBook — design

Date: 2026-12-04

## Why

The live server (API, MySQL, music files) runs in Docker on the main PC. With Docker and
everyday apps open, the PC sits near 90% of its 16 GB, which gets in the way of gaming while
listening on the site. Moving the server to the MacBook frees that memory on the PC.

## Goals

- api.vawes.app is served from the MacBook, with every account, playlist, follow, play count
  and uploaded song carried over.
- People who are signed in stay signed in (the sign-in keys move too).
- The site is down for at most about 10 minutes during the switch.
- A quick way back to the PC if something goes wrong.

## Non-goals

- Changing the app, the website (GitHub Pages) or the domain.
- Moving the test stack. It stays on the PC for development.

## Anti-goals

- Both machines serving api.vawes.app at once. Cloudflare would split visitors between them, and
  writes would land in two databases.
- Losing or mixing data: the move copies, it never edits the PC's data.

## Constraints

- The MacBook is Apple Silicon (arm64), 16 GB, about 30 GB free, Docker Desktop 29.8 running.
- api.vawes.app reaches the server through a Cloudflare Tunnel set up from the Cloudflare
  dashboard with a token. On the PC it runs as the `Cloudflared` Windows service.
- The Mac already runs an old VAWES copy (version 0.4.0, empty database, no music) from
  `~/Documents/Default Project/VAWES-Project`. It uses the same ports (5121, 3307) and volume names.
  Its unrelated containers (apache-php, mariadb, phpmyadmin) stay as they are.
- Production is rebuilt only from the `release` branch.

## Approaches

1. **Drive the Mac over SSH from the PC** (picked). One session does both sides, so the switch is
   one tight sequence.
2. Run a second Claude Code session on the Mac with a runbook. Two sessions coordinating through
   the user makes the switch slower and riskier.
3. The user types commands on the Mac. No setup, but slow and typo-prone during the switch.

The alternatives to moving at all (slimming Docker on the PC, or a cloud server) were offered;
the user chose the MacBook.

## How

**Layout on the Mac.** A fresh clone of the repo on the `release` branch at `~/vawes-server`,
started with `backend/docker-compose.yml` (project name `backend`, same ports and volume names).
`backend/.env` and `backend/secrets/` are copied from the PC over SSH, readable only by the user.
Because the clone tracks `release`, `backend/deploy.sh` works there for future updates.

**Data.**
- Database: `mysqldump` on the PC, imported on the Mac (a dump, not raw files, so it is safe
  across Windows/arm64).
- Music: the volume is packed with `tar` on the PC and unpacked into the Mac volume.
- Sign-in keys: the small keys volume is copied the same way, so existing sessions keep working.

**Order.**
1. Prepare (site stays up): remove the old copy and its empty volumes on the Mac, clone, copy
   secrets, install `cloudflared` with Homebrew, copy the music. Start the Mac stack with a trial
   copy of the database and check it on the Mac's own localhost.
2. Switch (site down):
   1. Stop the PC's API.
   2. Take a final database dump.
   3. Copy any music added since step 1, and the keys.
   4. Import the dump on the Mac.
   5. Start the Mac API and check it locally.
   6. Stop the PC's tunnel and set its service to Manual, so it can't come back on a reboot.
   7. Start the tunnel on the Mac.
3. Check: api.vawes.app answers from the Mac, profiles, songs and music play, and the PC's
   containers stay stopped.

**Rollback.** The PC's containers and volumes are only stopped, not deleted. Going back means
stopping the Mac tunnel, then starting the PC's API and its `Cloudflared` service. The PC copy is
kept for two weeks before anyone deletes it.

**Keeping the Mac up.** Done by the user, since they need the Mac password:
- Never sleep on the charger: `sudo pmset -c sleep 0`. The display can still sleep.
- Lid open, or closed only with an external display attached (a closed lid otherwise sleeps the Mac).
- Docker Desktop: "Start when you sign in".
- Turn off automatic macOS update installs, so updates happen when the user chooses.

The tunnel runs as a user launch agent, so it starts at sign-in alongside Docker. A reboot
without signing in leaves the site down until someone signs in.

## Left to the builder

- Exact command order and checks within each step.
- How the tunnel token gets from the PC to the Mac: copied over SSH, never printed.
- Reserving the Mac's address in the router is recommended to the user; the move itself uses the
  current address.

## Follow-ups (not part of this move)

- `backend/test-stack.sh seed` copies the song catalog from the PC's production database. After the
  move it needs to read from the Mac over SSH instead.
- Nightly database backups on the Mac.
