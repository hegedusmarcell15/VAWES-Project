# Listening now + Follow along — design

Target release: **1.1.0** (first of the 5+ features).

## Why

Make profiles feel alive and let people listen together: you open a friend's
profile, see what they're playing right now, and press **Listen along** so your
player follows theirs.

## What the user sees

- **Profile page:** while someone is playing, a glass "Listening now" card under
  their name: cover, title, artist, a live progress bar, and **Listen along**.
  Paused for more than a few minutes or closed the tab → the card disappears.
- **Listening along (follower):** a pill above the player: "Listening along with
  *Name*" + **Leave**. Your player mirrors the host: same song, same position
  (kept within ~2 s), pauses/resumes/seeks with them.
- **Host:** a small "3 listening along" chip in the player. No approval needed.
- **Privacy:** an "Share what I'm listening to" switch in profile settings, on
  by default. Off → no card, nobody can join, current followers are dropped.

## Rules (my calls, correct any)

- Anyone signed in who can see the profile can see the card and join. Profiles
  and recently-played are already public, so this exposes nothing new beyond the
  live position.
- You leave follow mode when you: press Leave, play something else yourself,
  skip, or the host stops sharing / goes offline (toast: "*Name* stopped
  listening"; your current song keeps playing).
- A follower's own seek/pause doesn't affect the host. Pausing yourself = leave.
- You can't follow someone who is following someone else (no chains); the card
  shows what they hear, and joining follows the original host.
- Volume, speed, shuffle and repeat stay yours. Speed is forced to 1× while
  following so positions don't drift.
- Only songs in the shared catalog can be followed (all songs are).

## How it's built

- **Transport:** ASP.NET Core SignalR hub at `/hubs/listening`, cookie auth
  (same `__Host-vawes-session` cookie, CORS already allows credentials). Client:
  `@microsoft/signalr` (~45 KB), loaded only after sign-in.
- **State:** in memory in the API (a singleton `ListeningSessions` service):
  per user `{ songId, positionSec, playing, updatedAt, connectionIds }`.
  Nothing new in the database except the privacy switch. A restart just clears
  who's listening. One API instance, so no backplane needed.
- **Host updates:** the player sends `Update(songId, position, playing)` on song
  change, play/pause, seek, and every 15 s as a heartbeat. No heartbeat for 60 s
  → treated as stopped.
- **Followers:** join a SignalR group per host. The server pushes the host's
  state on every update; the client computes the live position as
  `position + (now - updatedAt)` and corrects if it drifts > 2 s.
- **Profile card:** `GET /api/listening/{userId}` for the first paint, then the
  page subscribes to that user's updates over the same connection.
- **Privacy switch:** `users.share_listening TINYINT(1) NOT NULL DEFAULT 1`,
  added by `SchemaUpgrades` + a migration file, edited in profile settings.
- **Hosting:** WebSockets must pass through whatever fronts the API; SignalR
  falls back to long polling automatically if they don't.

## Non-goals (for 1.1)

- Chat, reactions, or "X joined" notifications.
- A home-page "Friends listening" list (good 1.2 candidate).
- Sharing the host's whole queue; followers only get the current song.

## Tests

- Backend: `ListeningSessions` (update, timeout, privacy off drops followers,
  no chains) as unit tests; hub auth rejects anonymous connections.
- Frontend: pure helpers for live-position and drift correction with
  `node --test`; manual two-browser check of join / skip / pause / leave.
