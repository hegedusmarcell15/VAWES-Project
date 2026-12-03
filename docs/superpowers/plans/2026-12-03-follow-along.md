# Listening now + Follow along Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Live "Listening now" card on profiles and a "Listen along" mode where a follower's player mirrors the host's.

**Architecture:** In-memory `ListeningSessions` singleton (pure, clock-injected) holds who plays what and who follows whom. A `[Authorize]` SignalR hub exposes it and pushes state to per-subject groups; a background sweeper expires silent hosts. The frontend adds a `ListeningProvider` that publishes the host's player state, drives the player while following, and feeds a profile card plus a pill above the player.

**Tech Stack:** ASP.NET Core 10 SignalR (shared framework), EF Core/MySQL, React 18, `@microsoft/signalr`.

**Spec:** `docs/superpowers/specs/2026-12-03-follow-along-design.md`

## Global Constraints

- Hub path: `/api/hubs/listening` (under `/api` so it shares the API base URL and proxy rules; deviation from the spec's `/hubs/listening`).
- Auth: existing `__Host-vawes-session` cookie; anonymous connections rejected.
- Heartbeat 15 s; host silent for 60 s = stopped; paused for 3 min = card hidden.
- Drift tolerance 2 s; follower speed forced to 1×.
- Privacy: `users.share_listening TINYINT(1) NOT NULL DEFAULT 1`, via `SchemaUpgrades` + migration file.
- UI copy in hu / en / zh. No new DB tables. Respect `prefers-reduced-motion`.
- No chains: joining a follower follows their host.
- The spec's `GET /api/listening/{userId}` is replaced by the hub's `Watch` call, which returns the same initial state.

## Review Focus

1. Follower's own song ends before the host's update arrives → must not count as "played something else" and drop them.
2. Host refreshes the tab (all connections drop for a second) → followers stay attached; only the 60 s timeout ends the session.
3. Host turns sharing off while people follow → followers get "stopped listening" immediately.
4. Two tabs for the same follower → leaving in one tab doesn't break the other's connection bookkeeping.
5. Host follows someone else → their own followers are moved to the new host (no chains), not stranded.

---

### Task 1: ListeningSessions service

**Files:** Create `backend/Vawes/Services/ListeningSessions.cs`; Test `backend/Vawes.Tests/ListeningSessionsTests.cs`

**Interfaces — Produces:**
- `record ListeningState(int HostId, string SongId, double PositionSec, bool Playing, DateTimeOffset UpdatedAt, int Listeners)`
- `ListeningSessions(TimeProvider clock)`
- `ListeningState Update(int userId, string songId, double positionSec, bool playing)` — also ends the user's own following.
- `IReadOnlyList<int> Stop(int hostId)` — returns dropped followers.
- `ListeningState? Get(int subjectId)` — resolves a follower to their host; null when absent, silent > 60 s, or paused > 3 min.
- `ListeningState? Join(int followerId, int targetId)` — resolves chains; null for self or nothing live. Moves the follower's own followers to the new host.
- `int? Leave(int followerId)` — returns host left.
- `int? FollowingHost(int userId)`, `IReadOnlyList<int> Followers(int hostId)`
- `IReadOnlyList<int> Sweep()` — removes silent hosts, returns their ids.

- [ ] Tests (xUnit, manual `TimeProvider` subclass): `UpdateThenGetReturnsState`, `GetResolvesFollowerToHost`, `JoinSelfReturnsNull`, `JoinFollowerFollowsTheirHost`, `HostFollowingSomeoneMovesTheirFollowers`, `StopReturnsDroppedFollowers`, `SilentHostExpiresAfter60s`, `PausedHostHiddenAfter3Min`, `UpdateWhileFollowingLeaves`, `ListenersCountsFollowers`.
- [ ] Run `dotnet test backend/Vawes.Tests --filter ListeningSessions` → FAIL, implement with a single lock, → PASS. Commit.

### Task 2: Hub, sweeper, privacy column

**Files:** Create `backend/Vawes/Hubs/ListeningHub.cs`, `backend/Vawes/Services/ListeningSweeper.cs`, `backend/migrations/2026-12-03-share-listening.sql`; Modify `Program.cs`, `Models/User.cs`, `Models/VaweContext.cs`, `Services/SchemaUpgrades.cs`, `Controllers/ProfileController.cs` (`UpdateProfileRequest.ShareListening`), `Controllers/AuthController.cs` (`PublicUser.shareListening`); Test `backend/Vawes.Tests/ListeningHubTests.cs`

**Interfaces — Produces (client contract):**
- Client → server: `Update(string songId, double positionSec, bool playing)`, `Stop()`, `Join(int targetId) → ListeningState?`, `Leave()`, `Watch(int subjectId) → ListeningState?`, `Unwatch(int subjectId)`.
- Server → client: `State(int subjectId, ListeningState? state)` to group `live:{subjectId}` (sent for the host and each follower on every change); `Listeners(int count)` to the host user; `FollowEnded(int hostId)` to a dropped follower.
- `ListeningNotifier` helper (in the hub file) used by hub, sweeper and ProfileController to broadcast a host's state / stop.

- [ ] Test `HubRejectsAnonymousNegotiate`: POST `/api/hubs/listening/negotiate?negotiateVersion=1` without cookie → 401.
- [ ] Test `ProfileUpdateStoresShareListening`: PUT `/api/profiles/me {shareListening:false}` then GET `/api/auth/me` → `shareListening == false`.
- [ ] Implement; `Update` rejected (and `Stop` broadcast) when `share_listening` is off; turning it off in `UpdateMe` stops the session. Hub tracks connections per user; follower's last connection gone → `Leave`. Sweeper every 15 s.
- [ ] `dotnet test` all green; commit.

### Task 3: Frontend live helpers + provider

**Files:** Create `src/listening/live.js`, `src/ListeningContext.jsx`; Modify `src/App.jsx`, `package.json` (`@microsoft/signalr`, test script); Test `tests/live.test.js`

**Interfaces — Produces:**
- `livePosition(state, nowMs) → seconds` (capped at song duration when given), `shouldResync(localSec, state, nowMs, toleranceSec = 2) → bool`, `hubUrl(apiBaseUrl) → string`.
- `useListening() → { connected, following: {hostId, name} | null, listeners, join(targetId, name), leave(), watch(subjectId, onState) → unwatch }`

- [ ] Tests: position advances only while playing; resync false within 2 s, true beyond; hubUrl maps `http://x/api` → `http://x/api/hubs/listening`.
- [ ] Provider: connects only when signed in (`withAutomaticReconnect`, `withCredentials`), publishes host state on song/play/pause/seek + 15 s heartbeat (not while following, not when sharing off); while following drives `play/seek/toggle`, forces speed 1×, leaves on user song change or pause (ignoring natural song end), toasts on `FollowEnded`.
- [ ] `npm test`, `npm run build`; commit.

### Task 4: UI

**Files:** Create `src/components/ListeningNowCard.jsx`, `src/components/FollowAlongBar.jsx`; Modify `src/pages/ProfilePage.jsx`, `src/components/Layout.jsx` (bar + privacy switch), `src/glass.css`

- [ ] Card on profile (hidden for self unless live; button hidden for self), live progress, Listen along / Leave.
- [ ] Bar above player: "Listening along with *Name*" + Leave; host chip "N listening along".
- [ ] Privacy switch in profile settings, saved through `PUT profiles/me`, then `refreshUser()`.
- [ ] Build, browser check (two sessions if available), commit.
