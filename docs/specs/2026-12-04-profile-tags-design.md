# Profile tags — design

Date: 2026-12-04 · Branch: `dev`

## Intent

The animated OWNER tag next to the owner's name is the one thing on a profile that says something about the person rather than their taste. This adds ten more tags in the same style, so a profile also shows who someone is on VAWES: staff, people the owner wants to recognise, and people who have earned something by using the app.

A tag only works if it means something. Nobody can give themselves a tag. Every tag is either automatic (from a role), earned (from real activity, worked out by the server), or given out by the owner/admins from the admin dashboard. People only choose which of their own tags to show.

**Success:** visitors read a tag at a glance and know what it means, people have earned tags to aim for, and the owner can recognise people without touching the database.

## Goals

- Ten new animated tags, each with its own icon, colours and motion, at the same quality as the OWNER tag.
- Earned tags are worked out by the server on every profile load, so they can't be faked and stay current.
- Admins give out the four given tags from the admin dashboard's Users tab. Each change goes in the audit log.
- Up to 3 tags show next to the name. People pick which ones in the customizer's Name tab.
- Earned tags you don't have yet show in the picker, greyed out, with what it takes to get them.

## Non-goals

- Tags anywhere except the profile page (follower lists, friends, search, listen-along). Same rule as the profile styles.
- Tags people type or design themselves.
- Progress numbers ("3 / 5 playlists"). The picker shows the goal only.
- Notifications when you earn a tag.
- A switch for the owner flag in the dashboard. It stays a database flag.

## Anti-goals (a failure even if it works)

- Anything that reads as an emoji or a sticker. Icons are clean single-colour SVG glyphs drawn like the OWNER crown, never emoji characters.
- A tag anyone can pick for themselves. That would empty the OWNER tag of meaning too.
- A cluttered name row. Never more than 3 tags.
- Changing how the OWNER tag looks today.

## The tags

Rank decides the default order and which 3 show by default. OWNER keeps its current design.

| Rank | Id | Label (en / hu / zh) | Who gets it | Look |
|---|---|---|---|---|
| 1 | `owner` | OWNER / TULAJDONOS / 所有者 | `users.is_owner` | Unchanged gold crown tag |
| 2 | `admin` | ADMIN / ADMIN / 管理员 | Admin access (`users.is_admin`) | Icy blue, shield glyph, a scan line sweeps across |
| 3 | `vip` | VIP / VIP / VIP | Given | Prism diamond glyph, rainbow glint travelling over a pale facet gradient |
| 4 | `artist` | ARTIST / ELŐADÓ / 艺术家 | Given | Holographic foil, small sound-wave glyph whose bars move |
| 5 | `supporter` | SUPPORTER / TÁMOGATÓ / 支持者 | Given | Deep red, heart glyph that beats, soft pulse ring |
| 6 | `beta` | BETA / BÉTA / 内测 | Given | Lime, flask glyph with rising bubbles |
| 7 | `early` | EARLY / ÚTTÖRŐ / 先行者 | One of the first 100 accounts | Sunrise orange, a sun disc rises behind the label |
| 8 | `veteran` | VETERAN / VETERÁN / 资深 | Account at least 365 days old | Bronze, laurel glyph, slow metallic sheen |
| 9 | `rising` | RISING STAR / FELTÖRŐ / 新星 | 25+ followers | Pink, star glyph with twinkles |
| 10 | `curator` | CURATOR / KURÁTOR / 策展人 | 5+ public playlists | Emerald, stacked-cards glyph that fans out |
| 11 | `repeat` | ON REPEAT / ISMÉTLÉSEN / 循环中 | 1,000+ plays | Violet, equalizer glyph with bouncing bars |

Earned-tag rules, exactly:

- `early`: the user's id is among the 100 lowest ids in `users` (fewer than 100 users have a lower id). Deleted accounts free up places; that's accepted.
- `veteran`: `created_at` is at least 365 days before now (UTC).
- `rising`: at least 25 rows in `follows` with the user as followee.
- `curator`: at least 5 playlists with `type = 'mine'` and `is_public` true, owned by the user. Same set the profile already loads.
- `repeat`: `users.play_count` is at least 1,000. This is a new lasting counter, not a count of `recently_played`. That table loses rows when someone presses "Clear history" on Home, and when an admin deletes a song. Clearing your history is a privacy action and must not cost you a tag. The counter goes up by one each time `POST api/playback/...` records a play: the same moment a `recently_played` row is added, with the same 5-minute rule for repeats. When the column is first added, it is filled once from the existing `recently_played` rows. Clearing history and deleting songs never lower it.

The thresholds live in one place on the server so they are easy to change.

Picker hints for earned tags you don't have (en / hu / zh):

- `early`: One of the first 100 accounts / Az első 100 fiók egyike / 前 100 个注册账户之一
- `veteran`: Have your account for a year / Legyen egyéves a fiókod / 注册满一年
- `rising`: Get 25 followers / Szerezz 25 követőt / 获得 25 位关注者
- `curator`: Make 5 public playlists / Készíts 5 nyilvános lejátszási listát / 创建 5 个公开歌单
- `repeat`: Play 1,000 songs / Hallgass meg 1000 dalt / 播放 1000 首歌曲

Given tags you don't have are not shown in the picker. Neither are OWNER or ADMIN.

## How it works

### Server

- New column `users.given_tags` VARCHAR(200) NULL: a comma-separated list of given tag ids (`vip`, `artist`, `supporter`, `beta`). Added by `SchemaUpgrades` on startup, plus a SQL file in `backend/migrations`, the same way `profile_style` was added.
- New column `users.play_count` INT NOT NULL DEFAULT 0 (see `repeat` above). Added the same way. The one-time fill from `recently_played` runs only in the step that adds the column, so it never runs twice.
- A tag catalog on the server (`Services/ProfileTags.cs`) holds the ids in rank order, which kind each is (role, given, earned), the thresholds, and one method that works out a user's tags in rank order.
- `GET api/profiles/{id}` returns a new `tags` field: every tag the user has, in rank order. It costs one extra count query (users with a lower id). Followers and public playlists are already counted there, and plays come from `play_count`.
- The profile style JSON gets a `tags` field: `null` means automatic, or a list of up to 3 tag ids the person chose to show. The server keeps only known tag ids, drops duplicates and anything past 3. It does not check ownership on save, because earned tags come and go. Ownership is checked when showing.
- The old `showOwnerTag` field stays readable. When `tags` is `null` and `showOwnerTag` is false, OWNER is left out of the automatic pick. Once someone picks tags, `tags` is the only thing that counts.
- New admin endpoint `PUT api/admin/users/{id}/tags` with body `{ "tags": [...] }`, behind the existing admin policy. Only given tag ids are accepted. Unknown or non-given ids are a 400. It saves, writes an audit entry (`user.tags`, with the new list as detail), and returns the user. The admin users list includes each user's given tags.
- Admins can't change their own given tags (400), the same way they already can't remove their own admin access or delete themselves. The one exception is the owner (`is_owner`), who may tag their own account: it's their app. The acting admin is found the way the existing self checks find them.

### Which tags show

Shown tags = the person's pick, if they made one, else their top 3 by rank (minus OWNER if the old switch hid it). Then keep only tags they still have, and at most 3. A tag they picked but lost simply doesn't show. This rule lives in one shared function in the client catalog so the profile and the customizer preview agree.

### Profile page

- The name row shows the chosen tags after the name, in the order picked (automatic picks in rank order).
- One `ProfileTag` component renders any tag: the pill, its glyph, its label, and whatever extra elements its animation needs. OWNER moves onto this component with its look unchanged.

### Customizer (Name tab)

- A "Tags" section replaces the owner-only "Show owner tag" switch. Everyone sees it.
- Your tags appear as toggle chips showing the real animated tag. Up to 3 can be on. With 3 on, the others are disabled with a short "Up to 3" hint.
- While the choice is automatic, the automatic picks show as on. Touching any chip turns the choice into an explicit list.
- Below them, earned tags you don't have yet, greyed and still, each with its hint.
- The live preview and the footer Reset behave as for every other style choice. Reset returns to automatic.

### Admin dashboard (Users tab)

- A Tags button per user opens a row (like the password-reset row) with the four given tags as toggle chips. Each click saves straight away, like the admin switch.
- The users table shows a user's given tags.
- On your own row the chips are disabled, unless you're the owner. The server enforces this too.

### Look and motion

- All tags share the OWNER tag's pill: size, font, letter spacing, padding, glow, and a moving shine. Each has its own colours, glyph and one signature motion (table above).
- CSS only, transform/opacity/background-position animations, no canvas or music signal.
- Reduced motion: every tag has a designed still pose with no animation.
- Light theme tone: tags keep their own colours. Readable labels on a light page are checked.
- In the picker, tags that aren't hovered, focused or on rest still, like the other swatches.
- The CSS goes in the generated `src/profile/profile.css` through the scratchpad generator's `ui.css`, like the OWNER tag today.

## Constraints

- Tag ids must match between `src` and `ProfileTags.cs`. A test checks this, like the style catalog test does.
- `users.profile_style` is VARCHAR(600). Adding `"tags":[...]` (at most ~40 characters) fits.
- hu/en/zh for every label, hint and new UI string.
- Never rebuild or touch the production stack (`backend/docker-compose.yml`). Build and check on the test stack (`bash backend/test-stack.sh up`, `npm run dev:test`).
- No new dependencies.

## Approaches considered

1. **The server works out every tag (chosen).** One source of truth, can't be faked, earned tags stay current. The profile page alone doesn't know play counts or who signed up first, and given tags have to be stored on the server anyway.
2. **The browser works out earned tags** from what the profile already sends. Rejected: plays and account order aren't sent, and it could be faked.
3. **Store every tag, refreshed by a background job.** Rejected: more moving parts, and the API has no scheduler.

## Calls made while writing this up

The owner left the design open ("be creative"), so these were settled without asking:

- ON REPEAT counts plays with a lasting counter, so clearing your history or songs being removed never takes the tag away.
- Admins can't give tags to themselves; only the owner can tag their own account.
- Thresholds: 5 playlists, 1,000 plays, 25 followers, first 100 accounts, 365 days.
- At most 3 tags show; automatic order is by rank, OWNER and ADMIN first.

## Left to the builder

- Exact glyph paths, colours and timings, within the looks in the table.
- Admin UI details beyond "Tags button, toggle chips, saves on click".
- Whether the tag count queries are combined.
- New UI string wording, beyond the labels and hints above.
