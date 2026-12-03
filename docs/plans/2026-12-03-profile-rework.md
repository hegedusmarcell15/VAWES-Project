# Profile customization rework — implementation plan

**Goal:** Replace every profile customization option with the approved light/material/music style, and add 10 more options to every group.

**Architecture:**
- `src/profile/catalog.js` is the single source of option ids, their flags (music, owner, round) and how each one renders (number of CSS layers, or a canvas draw).
- Four small components (`ProfileAvatar`, `ProfileBanner`, `ProfileName`, `ProfileBackdrop`) emit generic layer elements. `src/profile/profile.css` and the canvas draws in `src/profile/canvas/` give each option its look.
- One shared music signal (`src/player/musicLevel.js`), fed by an `AnalyserNode` in the audio engine, drives `--lvl` and `--kick` on subscribed elements and feeds every canvas.

**Tech Stack:** React 18 + Vite, plain CSS (`@property`, conic gradients, masks), Canvas 2D, Web Audio. ASP.NET Core 10 for the server whitelist. `node --test` and xUnit for tests.

**Spec:** `docs/specs/2026-12-03-profile-rework-design.md`. The visual reference is `design-previews/profile-lab.html`: its Prism, Vinyl, Pulse, Nebula, Orbit, Aurora, Horizon and Foil code is the approved standard and is ported, not redesigned.

## Global Constraints

- Ids, labels and legacy mappings come verbatim from the spec's Catalog and LEGACY sections.
- Ids starting with `owner-` are owner-only, enforced in both `normalizeStyle` and `ProfileStyle.cs`.
- Saved JSON keys: `avatarShape, avatarFrame, aura, backdrop, bannerFrame, bannerEffect, nameEffect, accent, showOwnerTag`. The old key `avatarGear` is read and mapped into `aura`, and never written.
- hu, en and zh labels for every option and every group title.
- `prefers-reduced-motion: reduce`: no animation, no music loop, canvases draw one still frame.
- At most 4 live canvases on the profile page. Customizer swatches run no canvas unless hovered or selected.
- Avatar pieces are sized in `em` (1em = avatar diameter).
- No commit message, comment or file may mention AI tools.

## Review Focus

1. **Opening and closing the customizer many times:** every rAF subscription, ResizeObserver and IntersectionObserver must be released on unmount, with no leaked loops. *Test in Task 3.*
2. **No audio yet** (AudioContext not created, or WebAudio missing): the signal stays idle and the page throws nothing. *Test in Task 3.*
3. **A catalog option marked `canvas`** without a matching draw function would render a blank layer. *Registry test in Task 4.*
4. **Long or multi-byte usernames with letter-splitting name effects** (wave, spectrum, echo, split): the name stays one accessible label, and emoji and accents aren't broken apart. *`splitName` test in Task 6.*
5. **A non-owner's style containing an owner-only legacy id** (`owner-wings`) must fall back to the default after mapping, not keep the mapped owner id. *Test in Task 1.*

---

### Task 1: Catalog, legacy map, normalize

**Files:**
- Create: `src/profile/catalog.js`
- Test: `tests/profileCatalog.test.js` (add to the `npm test` script)

**Interfaces:**
- Produces:
  - `DEFAULT_STYLE`: an object with the spec's keys and defaults (`circle`, `none` for the rest, `violet`, `true`).
  - `GROUPS`: an array of `{ key, tab, title: L(...), options: Option[] }`.
  - `Option = { id, label: L(hu,en,zh), music?: true, owner?: true, round?: true, layers?: number, canvas?: string, split?: true }`.
  - `LEGACY: { [groupKey]: { [oldId]: newId } }`, plus `LEGACY_KEYS = { avatarGear: 'aura' }`.
  - `optionOf(groupKey, id): Option | undefined`.
  - `normalizeStyle(raw, isOwner): Style`. It maps legacy keys first, then legacy ids, then the whitelist, then the owner check.
  - `styleEquals(a, b)`, `labelFor(label, lang)`, `uiText(key, lang)`, `isOwnerOnly(id)`.
  - `TABS`: `avatar` (avatarShape, avatarFrame, aura), `banner` (bannerFrame, bannerEffect), `name` (nameEffect), `page` (accent, backdrop).

- [ ] **Step 1: Write the failing tests** in `tests/profileCatalog.test.js`.
  - Group sizes, not counting `none`:
    ```js
    assert.equal(count('avatarShape'), 16); assert.equal(count('avatarFrame'), 20); assert.equal(count('aura'), 19)
    assert.equal(count('bannerFrame'), 25); assert.equal(count('bannerEffect'), 29); assert.equal(count('nameEffect'), 24)
    assert.equal(count('backdrop'), 15); assert.equal(count('accent'), 18)
    ```
  - Every option has non-empty `hu`, `en` and `zh` labels.
  - Every `LEGACY` target exists in its group.
  - `normalizeStyle({ avatarGear: 'ears' }, false).aura === 'glow'`, and the result has no `avatarGear` key.
  - `normalizeStyle({ avatarFrame: 'fire' }, false).avatarFrame === 'ember'`.
  - `normalizeStyle({ avatarGear: 'owner-wings' }, false).aura === 'none'`, but with `isOwner` true it gives `'owner-seraph'`.
  - `normalizeStyle({ nameEffect: 'nope', accent: 'teal' }, false)` gives `nameEffect: 'none'` and `accent: 'teal'`.
  - The `round` flag is set exactly on `vinyl, pulse, starlight, ember, hud, silk, heartbeat, waveform, facet, aurora, owner-sovereign, owner-corona`.
- [ ] **Step 2: Run** `npm test` and expect it to fail with "Cannot find module ../src/profile/catalog.js".
- [ ] **Step 3: Write `src/profile/catalog.js`.**
  - Ids, flags and LEGACY come from the spec. Write the hu and zh labels yourself.
  - Mark `music: true` exactly where the spec shows ♪.
  - Set `canvas` for: `pulse, waveform, heartbeat, aurora` (frames); `fireflies, dust, soundstage, constellation, rain` (auras); `spectrum, waveform, circuit` (borders); `aurora, horizon, starfield, warp, rain, snow, bokeh, fireflies, embers, waves, lightning, equalizer, particles, caustics, tunnel, meteors, lava, owner-supernova, glitter` (effects); `waves, stars, sparks, equalizer` (backgrounds).
  - Everything else is CSS, with `layers` from 1 to 5.
- [ ] **Step 4: Run** `npm test` and expect it to pass.
- [ ] **Step 5: Commit** `feat: profile style catalog with legacy mapping`.

### Task 2: Server whitelist, `aura`, legacy mapping

**Files:**
- Modify: `backend/Vawes/Services/ProfileStyle.cs`
- Create: `backend/Vawes.Tests/ProfileStyleTests.cs`
- Test: add a test to `tests/profileCatalog.test.js` that reads the `.cs` file

**Interfaces:**
- Consumes: the ids in `catalog.js` (Task 1).
- Produces:
  - `ProfileStyleDto.Aura`. `AvatarGear` stays only as a read-side legacy property, with `[JsonIgnore(Condition = WhenWritingNull)]` and null by default.
  - `ProfileStyleCatalog.Legacy`: a `Dictionary<string, Dictionary<string,string>>` matching the JS `LEGACY`.

- [ ] **Step 1: Write failing tests.**
  - JS: parse every `new() { ... }` HashSet in `ProfileStyle.cs` by its field name and assert it equals that group's catalog ids, including `none`.
  - C# (xUnit):
    - `Read("{\"avatarGear\":\"horns\"}", false).Aura == "backlight"`
    - `Read("{\"avatarFrame\":\"owner-royal\"}", true).AvatarFrame == "owner-sovereign"`
    - `Read("{\"avatarFrame\":\"owner-royal\"}", false).AvatarFrame == "none"`
    - `Serialize(Read(...))` doesn't contain `avatarGear`.
- [ ] **Step 2: Run** `npm test` and `dotnet test backend/Vawes.Tests/Vawes.Tests.csproj --filter ProfileStyle`, and expect both to fail.
- [ ] **Step 3: Implement.**
  - New HashSets copied from the catalog.
  - A `Legacy` map, applied in `Sanitize` before `Pick`.
  - `Aura = Pick(input?.Aura ?? MapLegacy("aura", input?.AvatarGear), Auras, "none", isOwner)`.
- [ ] **Step 4: Run both test commands** and expect them to pass.
- [ ] **Step 5: Commit** `feat: server accepts the reworked profile styles`.

### Task 3: Music signal

**Files:**
- Modify: `src/player/engine.js`. In `build()`, create an `AnalyserNode` (fftSize 2048, smoothingTimeConstant .72) and connect the filter that feeds `context.destination` to it as well. Expose it through `get analyser()`.
- Modify: `src/PlayerContext.jsx`. After `createAudioEngine()`, call `connectAnalyser(() => engine.analyser)`. On cleanup, call `connectAnalyser(null)`.
- Create: `src/player/musicLevel.js`
- Test: `tests/musicLevel.test.js`

**Interfaces:**
- Produces:
  - `signal`: `{ level: number, kick: number, bins: Float32Array(64), live: boolean }`. `live` is true only while an analyser returns non-silent data.
  - `connectAnalyser(getter: (() => AnalyserNode|null) | null): void`
  - `watch(el: HTMLElement): () => void`. It writes `--lvl` and `--kick` (3 decimals) on `el` every frame while subscribed.
  - `onFrame(cb: (t: number) => void): () => void`
  - `isRunning(): boolean`
  - `binsFrom(freq: Uint8Array, sampleRate: number, out: Float32Array): number`. This is a pure function: it fills 64 log bands (35 Hz–14 kHz, as in profile-lab `readSong`) and returns the low-band average.
  - The loop starts on the first subscriber. It stops when there are none, the document is hidden, or reduced motion is on.

- [ ] **Step 1: Write failing tests.**
  - `isRunning()` is false at start.
  - After `const off = onFrame(() => {})`, it's true. After `off()`, it's false. Stub `requestAnimationFrame` and `cancelAnimationFrame` on `globalThis`.
  - With `connectAnalyser(() => null)`, a few frames leave `signal.level` at 0, `signal.live` false, and no throw.
  - `binsFrom` with all-255 input fills every band above 0.9. All-zero input fills 0.
- [ ] **Step 2: Run** `npm test` and expect it to fail.
- [ ] **Step 3: Implement.**
  - The level follower and kick detection come from profile-lab `tick`/`readSong`: attack .45, release .07, kick threshold .07, kick decay .88.
  - Auto-gain peak decays by .996 per frame, with a floor of .25.
- [ ] **Step 4: Run** `npm test` and expect it to pass.
- [ ] **Step 5: Commit** `feat: shared music level signal from the player`.

### Task 4: Avatar — shapes, frames, auras

**Files:**
- Create: `src/profile/shapes.js`. It exports `SHAPES: { [id]: string }`, one SVG path `d` per shape in a 100×100 box, and `shapeMask(id): string`, a CSS `url("data:image/svg+xml,...")`.
- Create: `src/profile/useProfileCanvas.js`. It exports `useProfileCanvas(ref, drawId, { still })`. It registers with `onFrame`, keeps the canvas size in sync with a ResizeObserver (DPR capped at 2), and pauses while off-screen with an IntersectionObserver. With `still` set, it draws a single frame at t = 2.
- Create: `src/profile/canvas/index.js`. It exports `DRAW: { [drawId]: (g, w, h, t, signal) => void }`, plus one file per family (`avatar.js`, `banner.js`, `page.js`).
- Create: `src/profile/ProfileAvatar.jsx`, with props `{ style, size?: number, still?: boolean, children }`.
  - It renders `.pa` with `data-frame`, `data-aura` and `data-shape`, and `font-size: size`. When `size` is omitted, it uses `var(--pf-size)`.
  - Inside go `aura` layers, back frame layers, `.pa-pic` (holding `children`, masked by the shape, or a circle when the frame is `round`), front frame layers, and any canvas.
  - It calls `watch()` on its root when any chosen option has `music`.
- Create: `src/profile/profile.css`. It's imported by `ProfilePage.jsx`. It holds the avatar section for 20 frames and 19 auras, plus a reduced-motion block.
- Test: `tests/profileCatalog.test.js`, adding the registry test.

**Interfaces:**
- Consumes: `GROUPS` and `optionOf` from Task 1; `watch`, `onFrame` and `signal` from Task 3.
- Produces: `ProfileAvatar`, `useProfileCanvas`, `DRAW`, `SHAPES`, and the CSS class contract:
  - avatar layers: `.pa-a1…a5` (aura) and `.pa-f1…f5` (frame)
  - banner layers: `.pb-b1…b5` and `.pb-x1…x5`
  - name layers: `.pn-1…3`
  - background layers: `.pg-1…3`

- [ ] **Step 1: Write the failing test.** Every catalog option with `canvas` has a `DRAW[option.canvas]` function. Every shape id has a `SHAPES` path that starts with `M` and ends with `Z`.
- [ ] **Step 2: Run** `npm test` and expect it to fail.
- [ ] **Step 3: Implement the shapes and `ProfileAvatar`.**
  - Port Prism, Vinyl, Pulse, Nebula and Orbit from profile-lab exactly. In the app, `--accent` is `--pf-accent`.
  - Rim frames draw their outline with an inline `<svg viewBox="0 0 100 100" preserveAspectRatio="none">` that strokes `SHAPES[shape]`. `.pa` has `overflow: visible`, and `.profile-head` gets enough top padding that auras extending up to about 0.45em aren't clipped by the banner.
- [ ] **Step 4: Draw the other 15 frames and 17 auras** to the spec's table at the profile-lab standard.
  - Each one must still read at 44 px.
  - Each one needs a reduced-motion still pose.
- [ ] **Step 5: Check visually on the test site.** Add a temporary dev-only route `/dev/profile-gallery` in `App.jsx`, guarded by `import.meta.env.DEV`. It renders every option at 168, 88 and 44 px, and Task 8 also uses it. Fix anything that's mushy or clipped.
- [ ] **Step 6: Run** `npm test` and `npm run build`, and expect both to pass.
- [ ] **Step 7: Commit** `feat: reworked avatar shapes, frames and auras`.

### Task 5: Banner — borders and effects

**Files:**
- Create: `src/profile/ProfileBanner.jsx`, with props `{ style, className, children, still? }`.
  - It renders `<header class="profile-banner pb" data-border data-fx>`. Children (the image and the upload actions) come first.
  - Then the `.pb-sky` dim layer (shown for effects marked `music` or `canvas`), effect layers or canvas, then border layers.
  - It calls `watch()` when needed.
- Modify: `src/profile/profile.css`, adding the banner section.
- Modify: `src/profile/canvas/banner.js`

**Interfaces:**
- Consumes: Task 4's `useProfileCanvas`, `DRAW` and the layer contract.
- Produces: `ProfileBanner`.

- [ ] **Step 1:** Port Aurora and Horizon from profile-lab, including the sky dimming and canvas blur.
- [ ] **Step 2:** Draw the other 23 borders and 27 effects from the spec. Borders sit above the image and below the upload buttons.
- [ ] **Step 3:** Check every option in the dev gallery at full banner size and at swatch size (about 120×40).
- [ ] **Step 4: Run** `npm test` and `npm run build`, and expect both to pass.
- [ ] **Step 5: Commit** `feat: reworked banner borders and effects`.

### Task 6: Name effects, page backgrounds, accents

**Files:**
- Create: `src/profile/ProfileName.jsx`, with props `{ name, effect, as = 'h1', className }`.
  - It sets `aria-label={name}` and `data-text={name}`.
  - When the option has `split`, the letters render through `splitName`, each with `aria-hidden` and `--i`. This applies to `wave, spectrum, echo, split, glint`.
  - Spectrum letters read `signal.bins` through a small `onFrame` that writes `--b` on each letter span.
- Create: `src/profile/splitName.js`. It exports `splitName(name: string): string[]`. It splits by grapheme with `Intl.Segmenter`, falling back to `[...name]`, and turns spaces into ` `.
- Create: `src/profile/ProfileBackdrop.jsx`, with props `{ backdrop }`. It renders `.pg` layers or a canvas behind the profile page (`position:absolute; inset:0; z-index:-1`).
- Modify: `src/profile/profile.css`, adding the name, background and accent sections. All 18 accents are written as `[data-accent=…]{--pf-accent:…}`.
- Test: `tests/profileCatalog.test.js`

**Interfaces:**
- Consumes: Tasks 3 and 4.
- Produces: `ProfileName`, `ProfileBackdrop`, `splitName`.

- [ ] **Step 1: Write failing tests.**
  - `splitName('A b') ≡ ['A', ' ', 'b']`
  - `splitName('é👍🏽x').length === 3`
  - `splitName('').length === 0`
- [ ] **Step 2: Run** `npm test` and expect it to fail.
- [ ] **Step 3: Implement `splitName` and the components.** Port Foil from profile-lab. Draw the other 23 name effects and 15 backgrounds from the spec, and pick accent hex values that read on both tones.
- [ ] **Step 4:** Check the names at 3 sizes and the backgrounds behind real page text, in both the dark and light theme tones.
- [ ] **Step 5: Run** `npm test` and `npm run build`, and expect both to pass.
- [ ] **Step 6: Commit** `feat: reworked name effects, page backgrounds and accents`.

### Task 7: Wire the profile page and customizer, remove the old system

**Files:**
- Modify: `src/pages/ProfilePage.jsx`.
  - Use `normalizeStyle` from the catalog.
  - The banner becomes `<ProfileBanner>`. The avatar wrappers become `<ProfileAvatar>`, with the existing editable `<label>` and remove button passed as children. The h1 becomes `<ProfileName>`. Add `<ProfileBackdrop>`.
  - Drop the `ORNATE_FRAMES` logic.
- Modify: `src/components/ProfileCustomizer.jsx`.
  - Group by `TABS` and `GROUPS`.
  - Swatches use the components with `still` unless the option is hovered or selected. Avatar swatches are 44 px, banner swatches 120×40, name swatches show "Aa".
  - Add ♪, ◯ and ♛ badges, with titles from `uiText`.
  - Use a lazy grid (`content-visibility:auto` on groups).
- Modify: `src/api/profile.js`, only if it lists keys.
- Delete:
  - `src/avatarArt.js`
  - `src/components/AvatarGear.jsx`
  - `src/profileStyle.js`
  - the profile customization, avatar decoration and accessory blocks in `src/glass.css` (the current lines around "Profile customization" up to "Christmas mode", and "Avatar decorations" up to "What's new")
- Move: the owner tag and customizer drawer CSS into `src/profile/profile.css`, restyled to match.
- Remove: the dev gallery route from Task 4, or leave it guarded by `import.meta.env.DEV`. Never ship it in a production build.

- [ ] **Step 1:** Run `grep -rn "profileStyle\|AvatarGear\|avatarArt\|data-gear\|pf-ringed\|ORNATE" src`. Expect matches before the change and none after.
- [ ] **Step 2:** Make the changes above.
- [ ] **Step 3: Run** `npm test`, `npm run build` and `dotnet test backend/Vawes.Tests/Vawes.Tests.csproj`, and expect all to pass.
- [ ] **Step 4:** On the test site (`bash backend/test-stack.sh up`, `npm run dev:test`):
  - Open your own profile and open and close the customizer 10 times. The rAF count stays flat, measured by temporarily logging `isRunning()` and subscriber count.
  - Save a style, reload, and confirm it persisted.
  - In the test DB, set a profile's stored style to old JSON (`{"avatarFrame":"fire","avatarGear":"ears"}`). Its page shows Ember and Glow.
- [ ] **Step 5: Commit** `feat: profile page and customizer use the reworked styles`.

### Task 8: Full visual check

- [ ] **Step 1:** In the dev gallery and on a real profile, check every option at 168, 88 and 44 px:
  - with Simulated beat and with a real song playing
  - with nothing playing
  - with `prefers-reduced-motion` emulated
  - in a light theme tone
- [ ] **Step 2:** Use the Performance panel on a profile with a canvas frame, a canvas aura, a canvas banner and a canvas background. Expect no long frames over 16 ms during steady state.
- [ ] **Step 3:** Fix what fails, then run `npm test`, `npm run build` and `dotnet test`.
- [ ] **Step 4: Commit** the fixes as `fix: profile style polish`.
