# Profile tags implementation plan

**Goal:** ten new animated profile tags next to the OWNER tag: role, given and earned tags, with a picker for which ones show.

**Architecture:** The server owns the tag catalog (`Services/ProfileTags.cs`). It works out each user's tags on every profile load and returns them in rank order. The client mirrors the ids in `src/profile/tags.js`, with labels, glyphs and the "which tags show" rule. One `ProfileTag` component draws any tag. Its CSS goes through the profile.css generator.

**Tech stack:** React 18 + Vite, `node --test`. ASP.NET Core + EF Core (MySQL, InMemory in tests), xUnit.

**Spec:** `docs/specs/2026-12-04-profile-tags-design.md`

## Global constraints

- Tag ids, in rank order: `owner, admin, vip, artist, supporter, beta, early, veteran, rising, curator, repeat`. Given ids: `vip, artist, supporter, beta`.
- Thresholds: first 100 accounts, 365 days, 25 followers, 5 public playlists, 1,000 plays. At most 3 tags shown.
- hu/en/zh for every label, hint and new string. Labels and hints are copied from the spec's tables.
- The OWNER tag must look exactly as it does today.
- CSS is edited only in the generator sources under the scratchpad `gen/` folder (`ui.css`), then rebuilt with `node build.cjs`. Never edit `src/profile/profile.css` by hand.
- Never touch the production stack. Test on `bash backend/test-stack.sh up` and `npm run dev:test`.
- No new dependencies. No AI or tool mentions in code, commits or docs.

## Review focus

1. **A light theme tone with 3 tags:** every label stays readable. Checked by eye in Task 9.
2. **A phone-width name row** (375 px) with three long tags (TULAJDONOS, ISMÉTLÉSEN, FELTÖRŐ): the row wraps cleanly with nothing clipped. Task 9.
3. **Two fast clicks on admin tag chips:** the second click must not overwrite the first with a stale list. The chips are disabled while a save is in flight. Task 8.
4. **The schema upgrade on a database that already has plays:** `play_count` is filled once and not refilled on the next start. Task 2, on the test stack.
5. **Reduced motion and the picker:** every tag rests in a designed still pose. Tags in the picker that aren't on, hovered or focused do not animate. Task 6 and Task 9.

---

### Task 1: Server tag catalog and the style's `tags` field

**Files:**
- Create: `backend/Vawes/Services/ProfileTags.cs`
- Modify: `backend/Vawes/Services/ProfileStyle.cs` (DTO and `Sanitize`)
- Test: `backend/Vawes.Tests/ProfileTagsTests.cs`, `backend/Vawes.Tests/ProfileStyleTests.cs`

**Interfaces (produces):**
```csharp
public static class ProfileTags
{
    public const int EarlyAccounts = 100, VeteranDays = 365, RisingFollowers = 25, CuratorPlaylists = 5, RepeatPlays = 1000, MaxShown = 3;
    public static readonly IReadOnlyList<string> All;      // the 11 ids in rank order (one literal list, the client test reads it)
    public static readonly IReadOnlyList<string> Given;    // vip, artist, supporter, beta
    public sealed record Facts(bool IsOwner, bool IsAdmin, IReadOnlyCollection<string> Given, int EarlierAccounts,
        DateTime CreatedAt, int Followers, int PublicPlaylists, int Plays);
    public static IReadOnlyList<string> For(Facts facts, DateTime utcNow);   // rank order
    public static IReadOnlyList<string> ParseGiven(string? stored);          // known given ids only, unique, rank order
    public static string? SerializeGiven(IEnumerable<string> ids);           // null when empty
    public static List<string>? SanitizeShown(IEnumerable<string>? ids);     // null stays null; known ids, unique, first 3
}
// ProfileStyleDto gains: public List<string>? Tags { get; set; }   (null = automatic)
```

- [ ] **Step 1: Write the failing tests** in `ProfileTagsTests.cs`:
  - `EarnedTagsStartExactlyAtTheirThresholds`. A theory over each rule, true at the threshold and false one step below:
    - EarlierAccounts 99 → `early`; 100 → no `early`.
    - CreatedAt `now-365d` → `veteran`; `now-364d` → no `veteran`.
    - Followers 25 / 24 → `rising` / no `rising`.
    - PublicPlaylists 5 / 4 → `curator` / no `curator`.
    - Plays 1000 / 999 → `repeat` / no `repeat`.
  - `EveryTagComesBackInRankOrder`: all facts true and all given ids (passed in a shuffled order) → `For(...)` equals `ProfileTags.All`.
  - `NoFactsMeansNoTags`. Inputs: not owner, not admin, no given, 500 earlier accounts, created now, 0 followers/playlists/plays. Expected: empty.
  - `ParseGivenKeepsOnlyGivenIdsInRankOrder`: `"beta,vip,owner,zzz,vip"` → `["vip","beta"]`; `null` → empty.
  - `SanitizeShownKeepsThreeKnownUniqueIds`. `null` → `null`. `[]` → `[]`. `["vip","vip","nope","early","curator","repeat"]` → `["vip","early","curator"]`.

  In `ProfileStyleTests.cs`:
  - `StyleTagsAreSanitized`: `Sanitize(new ProfileStyleDto { Tags = ["vip","x","vip"] }, false).Tags` → `["vip"]`.
  - `OldStylesHaveAutomaticTags`: `Read("{\"accent\":\"teal\"}", false).Tags` is null, and the value survives `Serialize`/`Read`.
- [ ] **Step 2: Run** `dotnet test backend/Vawes.Tests --filter "FullyQualifiedName~ProfileTags|FullyQualifiedName~ProfileStyle"`. Expected: build fails because `ProfileTags` doesn't exist.
- [ ] **Step 3: Implement** `ProfileTags.cs` and the DTO field. `Sanitize` sets `Tags = ProfileTags.SanitizeShown(input?.Tags)`.
- [ ] **Step 4: Run** the same filter. Expected: all pass.
- [ ] **Step 5: Commit** `feat: server tag catalog and tag choice in the profile style`.

### Task 2: Stored data: given tags and a lasting play counter

**Files:**
- Modify:
  - `backend/Vawes/Models/User.cs`
  - `backend/Vawes/Models/VaweContext.cs`
  - `backend/Vawes/Services/SchemaUpgrades.cs`
  - `backend/Vawes/Controllers/PlaybackController.cs` (`RecordPlay`)
- Create: `backend/migrations/2026-12-04-profile-tags.sql`
- Test: `backend/Vawes.Tests/ProfileTagsTests.cs`

**Interfaces (produces):**
- `User.GivenTags`: `string?`, column `given_tags` VARCHAR(200) NULL.
- `User.PlayCount`: `int`, column `play_count` INT NOT NULL DEFAULT 0.

- [ ] **Step 1: Write the failing test** `RecordingAPlayAddsToTheLastingCount`:
  - Setup: register and log in a user through the API, then seed one song with audio.
  - `POST /api/playback/{songId}/play` → 200, and the user's `PlayCount` == 1.
  - The same play again straight away → still 1 (5-minute rule).
  - Remove that user's `RecentlyPlayed` rows through the context → `PlayCount` still 1.
- [ ] **Step 2: Run** `dotnet test backend/Vawes.Tests --filter FullyQualifiedName~ProfileTags`. Expected: build fails (`PlayCount` missing).
- [ ] **Step 3: Implement.**
  - Add the two properties and their column mappings.
  - `RecordPlay` loads the user and increments `PlayCount` in the same `SaveChangesAsync` that adds the row. No `ExecuteUpdate`, because the tests run on the InMemory provider.
  - `SchemaUpgrades`:
    - The column list gains an optional fill statement, run only right after that column is added.
    - `given_tags`: `ALTER TABLE users ADD COLUMN given_tags VARCHAR(200) NULL`.
    - `play_count`: `ALTER TABLE users ADD COLUMN play_count INT NOT NULL DEFAULT 0`, then the fill: ``UPDATE `users` u SET u.`play_count` = (SELECT COUNT(*) FROM `recently_played` r WHERE r.`user_id` = u.`id`)``.
    - Update the error message's column list.
  - The SQL file does the same in the style of `2026-12-03-profile-style.sql`. It is idempotent: the fill is guarded by the same "column was missing" flag, read before the ALTER.
- [ ] **Step 4: Run** the filter. Expected: pass.
- [ ] **Step 5: Check the upgrade on the test stack.**
  - Run `bash backend/test-stack.sh up`, then read the API logs. Expected: `added users.given_tags` and `added users.play_count`.
  - Query the test MySQL (`vawes-test-mysql-1`): the play count for user 62 equals its `recently_played` row count.
  - Restart the test API: no new "added" lines appear, and the counts are unchanged.
- [ ] **Step 6: Commit** `feat: store given tags and a lasting play count`.

### Task 3: The profile returns the user's tags

**Files:**
- Modify: `backend/Vawes/Controllers/ProfileController.cs` (`Get`, `UserProfile` record)
- Test: `backend/Vawes.Tests/ProfileTagsTests.cs`

**Interfaces:**
- Consumes `ProfileTags.For`, `ParseGiven`, `User.GivenTags`, `User.PlayCount`.
- Produces `UserProfile.Tags: IReadOnlyList<string>` (JSON `tags`), defaulting to empty.

- [ ] **Step 1: Write the failing test** `ProfileListsTagsInRankOrder`:
  - Seed the first user with `IsAdmin = true`, `GivenTags = "beta,vip"`, `PlayCount = 1000`, `CreatedAt = now`.
  - `GET /api/profiles/{id}` → `tags` == `["admin","vip","beta","early","repeat"]`.
- [ ] **Step 2: Run** the filter. Expected: FAIL (no `tags` property).
- [ ] **Step 3: Implement.**
  - `EarlierAccounts = await context.Users.CountAsync(u => u.Id < user.Id)`.
  - Followers and public playlists reuse the counts `Get` already has.
  - `IsAdmin` comes from `user.IsAdmin`.
- [ ] **Step 4: Run** the full backend suite `dotnet test backend/Vawes.Tests`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: profiles list the user's tags`.

### Task 4: Admins give out tags

**Files:**
- Modify: `backend/Vawes/Controllers/AdminController.cs`
- Test: `backend/Vawes.Tests/AdminConsoleTests.cs`

**Interfaces (produces):**
- `PUT /api/admin/users/{id}/tags`, body `{ "tags": string[] }`, returns the mapped user.
- `MapUser` gains `isOwner` and `tags` (given ids, rank order).

- [ ] **Step 1: Write the failing tests:**
  - `AdminCanGiveTags`: PUT `["beta","vip"]` on another user → 200. Their `GivenTags` parses to `["vip","beta"]`. The response `tags` is `["vip","beta"]`. One audit entry has action `user.tags`.
  - `AdminTagsOnlyAcceptGivenIds`: `["owner"]` → 400, `["nope"]` → 400, and the stored value is unchanged.
  - `AdminCannotTagThemselvesUnlessOwner`: PUT on your own id → 400. After setting your own `IsOwner = true` → 200.
  - `AdminUsersListShowsTags`: `GET /api/admin/users` includes `tags` and `isOwner` for each user.
- [ ] **Step 2: Run** `dotnet test backend/Vawes.Tests --filter FullyQualifiedName~AdminConsole`. Expected: the new tests FAIL (404 / missing property).
- [ ] **Step 3: Implement.**
  - A null `tags` list counts as empty.
  - Self check: the target's email equals `ActorEmail` and `!user.IsOwner` → 400 "You cannot change your own tags."
  - Audit detail: `"{username}: vip,beta"`, or `"{username}: none"` when empty.
- [ ] **Step 4: Run** the full backend suite. Expected: all pass.
- [ ] **Step 5: Commit** `feat: admins can give out profile tags`.

### Task 5: Client tag catalog

**Files:**
- Create: `src/profile/tags.js`, `tests/profileTags.test.js`
- Modify:
  - `src/profile/catalog.js` (`DEFAULT_STYLE.tags = null`, `normalizeStyle`, UI strings)
  - `package.json` (add the test file to `npm test`)

**Interfaces (produces):**
```js
export const MAX_SHOWN = 3
// Rank order. kind: 'role' | 'given' | 'earned'. hint only on earned tags.
// glyph: array of SVG path strings (24x24 viewBox), rendered as separate <path class="g1..gN">.
// bits: number of extra <i> elements the animation uses.
export const TAGS = [{ id, kind, label: { hu, en, zh }, hint?, glyph: string[], bits: number }]
export const GIVEN_TAGS            // ids with kind 'given'
export const tagOf = (id) => tag | undefined
export function normalizeTags(raw) // not an array → null; else known ids, unique, first 3
export function shownTags(owned, style) // string[]
```
New `uiText` keys: `tags` (Címkék / Tags / 标签), `tagsHint` (Legfeljebb 3 látszik / Up to 3 show / 最多显示 3 个), `tagsLocked` (Még megszerezhető / Still to earn / 待解锁). Remove `ownerTag`; keep `ownerTagLabel` only if something still uses it.

- [ ] **Step 1: Write the failing tests** in `tests/profileTags.test.js`:
  - `tag ids match the server, in rank order`: read `ProfileTags.cs` and pull the `All` and `Given` literals. They must equal the `TAGS` ids and `GIVEN_TAGS`.
  - `every tag has three labels and a glyph; every earned tag has three hints`.
  - `automatic shows the top 3 by rank`: `shownTags(['repeat','owner','vip','early'], { tags: null, showOwnerTag: true })` → `['owner','vip','early']`.
  - `the old switch hides OWNER from the automatic pick`: `shownTags(['owner','vip'], { tags: null, showOwnerTag: false })` → `['vip']`.
  - `a pick keeps its order and drops tags you lost`: `shownTags(['vip','curator'], { tags: ['curator','early','vip'] })` → `['curator','vip']`.
  - `an empty pick shows nothing, and a pick beats the old switch`:
    - `shownTags(['vip'], { tags: [] })` → `[]`.
    - `shownTags(['owner'], { tags: ['owner'], showOwnerTag: false })` → `['owner']`.
  - `normalizeTags cleans a pick`:
    - `null` → `null`.
    - `'vip'` → `null`.
    - `['vip','vip','nope','early','curator','repeat']` → `['vip','early','curator']`.
  - `normalizeStyle keeps the tag pick`:
    - `normalizeStyle({ tags: ['vip'] }, false).tags` deep-equals `['vip']`.
    - `normalizeStyle({}, false).tags` → `null`.
- [ ] **Step 2: Run** `node --test tests/profileTags.test.js`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `tags.js` (labels and hints copied from the spec) and the catalog changes. `normalizeStyle` handles the `tags` key with `normalizeTags`.
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: client tag catalog and which-tags-show rule`.

### Task 6: `ProfileTag` component, the tag looks, the profile page

**Files:**
- Create: `src/profile/ProfileTag.jsx`
- Delete: `src/components/OwnerTag.jsx`
- Modify:
  - `src/pages/ProfilePage.jsx` (CRLF file: normalize, edit, write back with CRLF)
  - Generator `gen/ui.css`, then rebuild `src/profile/profile.css`
- Test: `tests/profileTags.test.js`

**Interfaces:**
- `ProfileTag({ id, still = false, className = '' })` renders `span.ptag[data-tag=id]`. It sets `data-still` when still, and `title` = label. Inside: `svg.ptag-glyph` with the glyph paths, `span.ptag-text`, and `bits` × `i.ptag-bit`.
- Consumes `tagOf`, `shownTags`, `labelFor`.

- [ ] **Step 1: Write the failing test** `profile.css styles every tag`: for each id, `profile.css` contains `.ptag[data-tag=<id>]`, and the reduced-motion block mentions `.ptag`.
- [ ] **Step 2: Run** `node --test tests/profileTags.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Shared CSS:** the OWNER tag's pill becomes shared `.ptag` rules, with the shine as `.ptag::after`.
  - **OWNER:** its colours, glow, crown and sparks move under `.ptag[data-tag=owner]` with identical values. Its three sparks are its `bits`.
  - **The 10 new looks:** one signature motion each, per the spec table.
  - **Still:** `[data-still]` and `prefers-reduced-motion` stop all animation and hide bits that only make sense moving.
  - **Light tone:** checked under `:root[data-theme-tone=light]`.
  - **Profile page:** renders `shownTags(profile.tags ?? [], style).map(id => <ProfileTag key={id} id={id} />)` where the OwnerTag was.
  - **Rebuild:** run `node build.cjs` in `gen/`.
- [ ] **Step 4: Run** `npm test` and `npm run build`. Expected: pass, build OK.
- [ ] **Step 5: Check by eye** on the test site.
  - The owner's profile looks the same as before.
  - A dev-only page or the gallery shows all 11 tags, moving and still.
- [ ] **Step 6: Commit** `feat: animated profile tags`.

### Task 7: Tag picker in the customizer

**Files:**
- Create: `src/components/TagPicker.jsx`
- Modify:
  - `src/components/ProfileCustomizer.jsx` (replace the owner switch, pass `ownedTags`)
  - `src/pages/ProfilePage.jsx` (pass `ownedTags={profile.tags ?? []}`)
  - `gen/ui.css` (picker styles), then rebuild

**Interfaces:**
- `TagPicker({ owned: string[], draft: Style, onChange: (patch) => void, language })`.
- Clicking a chip sends `onChange({ tags: next })`. `next` is computed from `shownTags(owned, draft)`: remove the tag if it's on, else append it. Appending is refused at 3.

- [ ] **Step 1: Build it.**
  - The Name tab shows a "Tags" section to everyone. If the person owns no tags, it only shows the locked list.
  - Owned tags show as toggle buttons wrapping a `ProfileTag`. The tag is still unless it's on, hovered or focused. Each button has `aria-pressed`. Buttons that are off are disabled while 3 are on, with the `tagsHint` text shown.
  - The locked list holds earned tags not owned: a still, greyed `ProfileTag` plus its hint.
  - Reset returns `tags` to `null` through the existing reset.
- [ ] **Step 2: Check on the test site** as nova-test (id 62). Turning chips on and off updates the live preview, Save keeps the pick after a reload, and Reset goes back to automatic.
- [ ] **Step 3: Run** `npm test` and `npm run build`. Expected: pass.
- [ ] **Step 4: Commit** `feat: pick which tags show on your profile`.

### Task 8: Tags in the admin dashboard

**Files:**
- Modify:
  - `src/pages/AdminDashboard.jsx`
  - `src/LanguageContext.jsx` (hu/en/zh: `adminTags` = Címkék / Tags / 标签, `adminTagsSelf` = A saját címkéidet nem módosíthatod / You can't change your own tags / 不能修改自己的标签)
  - `src/auth.css` if styles are needed

**Interfaces:** consumes `PUT admin/users/{id}/tags`, `MapUser.tags`, `MapUser.isOwner`, `GIVEN_TAGS`, `tagOf`.

- [ ] **Step 1: Build it.**
  - **Tags button:** each user row gets one. It opens an editor row like the reset-link row, with the four given tags as toggle chips showing their labels.
  - **Saving:** each click PUTs the full new list, built from the row's current `tags`, and then refreshes.
  - **While saving:** chips are disabled while `busy` (Review focus 3).
  - **Your own row:** chips are disabled with the `adminTagsSelf` title, unless that row's `isOwner` is true.
  - **Status column:** small tag labels show next to the admin badge.
- [ ] **Step 2: Check on the test site** as a test admin.
  - Give and remove VIP on nova-test. The profile updates after a reload.
  - The audit tab shows `user.tags`.
  - Fast double clicks don't lose a change.
- [ ] **Step 3: Run** `npm test` and `npm run build`. Expected: pass.
- [ ] **Step 4: Commit** `feat: give out profile tags from the admin dashboard`.

### Task 9: Whole check on the test site

- [ ] Light and dark tone with 3 tags (Review focus 1).
- [ ] 375 px width with three long Hungarian labels (Review focus 2).
- [ ] Reduced motion: still poses (Review focus 5).
- [ ] Performance: the profile with 3 tags plus a busy style keeps frame times in line with the previous check (median about 6 ms).
- [ ] `npm test`, `dotnet test backend/Vawes.Tests` and `npm run build` all pass.
