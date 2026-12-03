# Profile customization rework — design

Date: 2026-12-03 · Target: VAWES 1.3.0 · Branch: `dev`

## Intent

The profile customizations (avatar frames, accessories, banner borders and effects, name effects, page backgrounds) look cheap. The illustrated pieces read as stickers or emoji: cartoon flames, cat ears, horns, a party hat, heart icons. They clash with the glass design the rest of the app now has.

This rework redraws every option to the quality of the approved look-test page (`design-previews/profile-lab.html`). It also adds ten more options to every group.

**Success:** a profile you would screenshot and show someone. Every option looks deliberate and premium, nothing looks like clip-art, and a good share of the options react to the music.

## Goals

- Redraw every existing option in the new style: light, material and motion instead of illustrated objects.
- Add 10 options to every group (table below).
- Music-reactive options pulse with whatever the viewer is playing.
- Existing saved choices carry over to the closest new design, so nobody's profile resets.
- Keep the owner-only tier, and give it a few of the new pieces.

## Non-goals

- Showing frames or auras outside the profile page (friend rows, search results, lists). The profile page is the only place styles render today, and that stays.
- Unlockables, prices or rarity. Everything stays free, except the owner-only items.
- A new customizer concept. Same panel, same tabs, better contents.

## Anti-goals (a failure even if it works)

- Anything that reads as an emoji or sticker: animals, hats, food, cartoon fire, heart icons.
- A profile page that stutters, or a customizer that lags because 165 previews all animate at once.
- Effects that look fine big but turn to mush at the 44 px swatch size.

## Constraints

- The option ids must match between `src` and `backend/Vawes/Services/ProfileStyle.cs`. The server whitelists every id and drops unknown ones to the default.
- `users.profile_style` is VARCHAR(600) JSON. The new style object must fit, which it does easily.
- Ids starting with `owner-` are owner-only. Both client and server enforce this.
- hu/en/zh labels for every option, like the rest of the app.
- Respect `prefers-reduced-motion`: show a designed still pose and turn music reactivity off. Every effect must look good frozen.
- Works on both dark and light theme tones (`data-theme-tone`).
- Banner and avatar uploads keep working exactly as today.

## Approaches considered

1. **Layered CSS, SVG where a real outline is needed, canvas for particles and live audio.** *(Picked, approved through the look-test.)* This keeps things crisp at any size and cheap to render. Each option uses the cheapest medium that achieves the look.
2. **Illustrated SVG artwork for everything,** which is how the current frames and accessories are drawn. This produced the sticker look we're replacing, and it doesn't do light or glow well.
3. **WebGL shaders for every effect.** Richest look, but heavy: a GPU context per effect, slow startup, and no graceful still pose. It's overkill next to what CSS and canvas already achieved in the look-test.

## The look (approved standard)

The look-test page is the reference. These are the rules it follows:

- Light and material, not objects: glass, metal, foil, light rays, glow, particles, sound.
- The accent colour drives every piece. Most pieces also use the app's cyan and pink.
- Motion is slow and continuous; the music adds the energy on top.
- Sizes are relative: avatar pieces are sized in `em`, where 1em is the avatar diameter, so one definition works at 168, 88 and 44 px.
- A dark "jewel gap" separates frames from the photo, so frames never blur into the picture.

## Music signal

- `src/player/engine.js` gets an `AnalyserNode` tapped from the end of the EQ chain, in parallel to the speakers. The tap needs no extra gesture, because the context already starts on the first play.
- A new `src/player/musicLevel.js` holds one shared `requestAnimationFrame` loop. It runs only while at least one subscriber is mounted, the tab is visible, and reduced motion is off. Each frame it computes:
  - `level`: a smoothed loudness from 0 to 1 (fast attack, slow release, auto-gain).
  - `kick`: a beat onset from 0 to 1 that decays each frame.
  - `bins`: 64 log-spaced frequency bands from 0 to 1.
- CSS pieces subscribe with an element. The loop writes `--lvl` and `--kick` onto that element only, never onto `:root`, to avoid restyling the whole page.
- Canvas pieces read `bins`, `level` and `kick` directly in the same loop.
- When nothing is playing, values ease to 0 and canvas pieces fall back to a slow idle wave. It's always the **viewer's** music: on someone else's profile, their effects follow what you're playing.

## Rendering rules

- **One loop for all canvases** on the page. It pauses canvases that are off-screen (IntersectionObserver), caps resolution at 2× DPR, and resizes them with a ResizeObserver.
- **Budget:** the profile page holds 60 fps on a mid-range laptop. At most four canvases are live at once (banner, frame, aura, background).
- **Overflow:** auras and frames extend past the avatar box (up to about 0.45em on every side). The profile header leaves room for that rather than clipping it.
- **Customizer swatches don't run canvases.** Canvas options draw one still frame as their swatch, and animate only while hovered or selected. CSS swatches may animate.
- **Shapes:** each avatar shape is one SVG path in a 100×100 box, used as a CSS `mask`. Frames are one of two kinds:
  - *Rim* frames follow the chosen shape. They're drawn as an SVG stroke of the same path, plus CSS light.
  - *Round* frames only work as a circle (vinyl, spectrum and so on). Picking one shows the avatar as a circle; the saved shape is kept and returns with a rim frame or None. The customizer marks round frames with a small ◯ badge.

## File layout

- `src/profile/catalog.js` replaces `src/profileStyle.js`. Each option is `{ id, label: L(hu,en,zh), music?, owner?, round?, render: 'css'|'canvas' }`. It also holds `normalizeStyle` and `LEGACY` (the old-to-new id map).
- `src/profile/shapes.js`: the shape paths.
- `src/profile/ProfileAvatar.jsx`, `ProfileBanner.jsx`, `ProfileName.jsx`, `ProfileBackdrop.jsx`: the pieces rendered on the profile page and inside swatches.
- `src/profile/canvas/*.js`: one draw function per canvas option.
- `src/profile/profile.css`: all profile styling, moved out of `src/glass.css`. The old profile block in `glass.css` is deleted.
- Deleted: `src/avatarArt.js`, `src/components/AvatarGear.jsx`.
- `ProfileCustomizer.jsx` stays and is restyled to fit the new catalog and badges.
- Backend: `ProfileStyle.cs` gets the new whitelists, the `aura` field, and the legacy map.

## Data shape

```json
{ "avatarShape": "circle", "avatarFrame": "none", "aura": "none", "backdrop": "none",
  "bannerFrame": "none", "bannerEffect": "none", "nameEffect": "none", "accent": "violet",
  "showOwnerTag": true }
```

`avatarGear` is renamed to `aura`. On read, both client and server accept the old `avatarGear` key and map its value through `LEGACY`. Any other old id that no longer exists is also mapped through `LEGACY` before validation. Saving writes only the new keys.

## Catalog

♪ = reacts to music · ◯ = round-only frame · ♛ = owner-only. Ids are final; labels can be polished by the builder.

### Avatar shapes — 16 (was 6)

Kept: `circle`, `squircle`, `hexagon`, `diamond`, `star` (softened points), `blob` (slowly morphing).

New: `tile` (rounded square), `octagon`, `pentagon`, `shield`, `scallop` (12 soft lobes), `drop` (teardrop), `leaf` (two opposite rounded corners), `arch` (round top, flat bottom), `triangle` (rounded), `burst` (8-point seal).

### Avatar frames — 20 (was 10)

| id | Look |
|---|---|
| `prism` | Iridescent glass ring, jewel gap, circling colour, two glints, breathing bloom. ♪ |
| `vinyl` ◯ | Avatar as a record label: fine grooves, accent label edge, reflections flash on the beat. ♪ |
| `pulse` ◯ | Live mirrored spectrum ring, bass on top. Idles as a slow wave. ♪ |
| `lumen` | Thin white light ring with one bright arc travelling round it. |
| `chrome` | Polished liquid-metal rim with sharp moving reflections. |
| `goldleaf` | Brushed gold rim with fine engraved ticks and a slow glint. |
| `frost` | Thick frosted-glass bezel that blurs what's behind it, with a white edge highlight. |
| `neon` | Two-colour neon tube with real glow and the odd flicker. ♪ |
| `starlight` ◯ | Dark ring full of slowly turning tiny stars. |
| `plasma` | Electric arcs crawling along the rim. ♪ |
| `ember` ◯ | Molten glowing edge, heat shimmer, tiny embers drifting off the top. |
| `hud` ◯ | Sci-fi interface: segmented rings turning at different speeds, ticks, a scanning arc. |
| `silk` ◯ | Two ribbons of soft light twisting round the avatar with depth. |
| `heartbeat` ◯ | ECG line travelling round the ring that spikes on the beat. ♪ |
| `waveform` ◯ | Circular oscilloscope line drawn from the live audio. ♪ |
| `duotone` | Hard-split accent and white rim, slowly rotating. Minimal. |
| `facet` ◯ | Cut-gem rim: polygon facets catching light as it turns. |
| `aurora` ◯ | Aurora colours flowing along the rim with soft rays outward. ♪ |
| `owner-sovereign` ◯ ♛ | Layered gold and deep-violet rims, rotating engraved ticks, diamond glints. |
| `owner-corona` ◯ ♛ | Solar corona of flowing plasma light; flares on the beat. ♪ |

### Auras — 19 (replace the 9 accessories)

| id | Look |
|---|---|
| `nebula` | Coloured gas swirling behind the avatar, a few twinkling stars. ♪ |
| `orbit` | Two comets on tilted orbits passing behind and in front. ♪ |
| `glow` | Simple soft accent glow that breathes. ♪ |
| `halo` | Thin floating ellipse of light above the head with bloom. Light, not a gold ring. |
| `fireflies` | Tiny warm lights drifting around the avatar. |
| `rays` | Soft light beams fanning out from behind, slowly turning. |
| `ripple` | Rings of light expanding outward on each beat. ♪ |
| `smoke` | Soft wisps of smoke curling up behind. |
| `dust` | Glittering dust motes slowly orbiting. |
| `backlight` | Strong studio rim-light from one side. |
| `bokeh` | Large soft out-of-focus circles behind. |
| `soundstage` | Light bars rising behind the avatar like a skyline. ♪ |
| `chroma` | Red, green and blue offset copies of the avatar's glow that split on the beat. ♪ |
| `rain` | Fine streaks of light rain behind. |
| `field` | Curved field lines arcing around the avatar, flowing. |
| `vortex` | Spiral of light turning behind. ♪ |
| `constellation` | Stars linked by thin lines, slowly drifting. |
| `owner-seraph` ♛ | Two wings made of fine light strands: abstract, not drawn feathers. |
| `owner-crownlight` ♛ | A crown drawn only in glowing lines, floating above. |

### Banner borders — 25 (was 15)

| id | Look |
|---|---|
| `glow` | Soft accent inner glow along the edge. |
| `glass` | Thick glass bevel with a top highlight. |
| `neon` | Neon tube edge with brighter corners. ♪ |
| `chrome` | Polished metal frame with a moving reflection. |
| `gold` | Fine gold line. |
| `ribbon` | Silk ribbon of light wrapping the corners. |
| `lightrun` | One bright comet of light running round the edge. |
| `corners` | Camera viewfinder brackets with focus ticks. |
| `double` | Hairline double rule, editorial. |
| `film` | Refined film-strip perforations top and bottom. |
| `marquee` | Theatre-marquee bulbs chasing round the edge. ♪ |
| `dashflow` | Flowing dashed line. |
| `pixel` | Stepped 8-bit edge. |
| `sunset` | Warm gradient edge glow. |
| `frost` | Frost crystals growing in from the corners. |
| `spectrum` | The top and bottom edges are live EQ bars. ♪ |
| `waveform` | Oscilloscope line along the bottom edge. ♪ |
| `holo` | Holographic stripes with sparkles. |
| `deco` | Art-deco geometric corner ornaments in lines. |
| `blueprint` | Technical-drawing frame with measurement ticks. |
| `velvet` | Soft dark vignette with a thin accent rim. |
| `circuit` | Circuit traces along the edges, with pulses travelling on the beat. ♪ |
| `prism` | Rainbow glass refraction along the edge. |
| `owner-regal` ♛ | Gold-and-violet double frame with glinting corner jewels. |
| `owner-solar` ♛ | Molten light edge with flowing plasma. ♪ |

### Banner effects — 29 (was 19)

| id | Look |
|---|---|
| `aurora` | Northern-light curtains over a dimmed sky. ♪ |
| `horizon` | Glowing horizon line shaped by the song, reflection, floor grid, sparks. ♪ |
| `starfield` | Parallax stars with depth. |
| `warp` | Hyperspace light streaks that speed up on the beat. ♪ |
| `rain` | Rain on glass with droplets running down. |
| `snow` | Soft depth-of-field snowfall. |
| `bokeh` | Drifting city-light bokeh. |
| `fireflies` | Warm drifting lights. |
| `embers` | Glowing embers rising on heat. |
| `clouds` | Slow drifting fog and clouds. |
| `waves` | Layered liquid waves along the bottom; their height follows the music. ♪ |
| `synthwave` | Retro sun and perspective grid, refined. ♪ |
| `lightning` | Lightning flashes inside clouds on strong beats. ♪ |
| `holo` | Holographic foil sheen over the banner. |
| `grain` | Film grain and warm light leaks. |
| `crt` | Scanlines, slight curvature, faint flicker. |
| `halftone` | Halftone dot shading that swells with the music. ♪ |
| `spotlight` | Dark vignette with a slowly moving spotlight. |
| `glitter` | Fine glitter catching the light. |
| `silk` | Slow flowing fabric folds. |
| `equalizer` | Full-width spectrum bars along the bottom. ♪ |
| `particles` | Particle field flowing on noise; bursts on the beat. ♪ |
| `lightleaks` | Warm photographic light leaks drifting across. |
| `caustics` | Underwater light caustics rippling. |
| `smoke` | Smoky wisps. |
| `tunnel` | Concentric rings zooming towards you. ♪ |
| `meteors` | Shooting stars every few seconds. |
| `lava` | Slow lava-lamp blobs in accent colours. |
| `owner-supernova` ♛ | Exploding star with shockwaves on the beat. ♪ |

### Name effects — 24 (was 14)

| id | Look |
|---|---|
| `foil` | Silver holographic chrome, light sweep, glow follows music. ♪ |
| `gradient` | Slowly shifting accent gradient. |
| `glow` | Soft neon glow. ♪ |
| `chrome` | High-contrast dark-mirror steel. No rainbow. |
| `glint` | Single sparkles glinting off the letters. |
| `outline` | Hollow letters with a fill sweeping through. |
| `extrude` | 3D extrusion in the accent colour with a long shadow. |
| `glitch` | Refined colour-split glitch, triggered on the beat. ♪ |
| `typewriter` | Typed out with a caret. |
| `wave` | Letters bob; the bob gets bigger with the music. ♪ |
| `spectrum` | Each letter lights up with its own frequency band. ♪ |
| `neon` | Neon-sign tube letters with flicker. |
| `editorial` | Elegant serif with a soft gradient. |
| `signature` | Handwritten script that draws itself in. |
| `gold` | Polished gold metal. |
| `frosted` | Frosted-glass letters. |
| `ink` | Watercolour ink bleeding through the letters. |
| `pixel` | Pixel letters with scanlines. |
| `echo` | Fading ghost copies trailing behind; more of them with the music. ♪ |
| `split` | Letters cut horizontally, the halves sliding apart and back. |
| `aurora` | Aurora colours flowing through the letters. |
| `engraved` | Letters carved into metal. |
| `hologram` | Translucent hologram with scanlines and flicker. |
| `owner-molten` ♛ | Molten glowing letters with heat shimmer and tiny embers. |

### Page backgrounds — 15 (was 5)

`mesh` (soft accent mesh gradient), `silk`, `dotmatrix`, `blueprint`, `pinstripe`, `plasma`, `sparks` (slow floating light points), `topo` (topographic contour lines), `waves` (field of sound-wave lines ♪), `stars`, `grain`, `shards` (blurred glass shapes), `rays` (sun rays from the top), `halftone`, `equalizer` (faint giant spectrum ♪). All are quiet enough to keep page text readable, on both light and dark tones.

### Accent colours — 18 (was 8)

Kept: violet, cyan, pink, orange, green, red, gold, white. New: teal, blue, indigo, lime, coral, rose, amber, mint, lavender, crimson.

## Carrying old choices over (`LEGACY`)

- **Frames:**
  - fire → ember
  - sakura → silk
  - cyber → hud
  - frost → frost
  - galaxy → starlight
  - storm → plasma
  - hearts → heartbeat
  - gilded → goldleaf
  - owner-inferno → owner-corona
  - owner-royal → owner-sovereign
- **Accessories → auras:**
  - halo → halo
  - ears → glow
  - headphones → soundstage
  - horns → backlight
  - party → dust
  - wings → rays
  - flowers → fireflies
  - owner-crown → owner-crownlight
  - owner-wings → owner-seraph
- **Banner borders:**
  - aurora → ribbon
  - rainbow → prism
  - hazard → marquee
  - ants → dashflow
  - ice → frost
  - owner-royal → owner-regal
  - owner-inferno → owner-solar
  - All others keep their id.
- **Banner effects:**
  - sparkle → glitter
  - scanlines → crt
  - vignette → spotlight
  - grid → synthwave
  - petals → silk
  - stars → starfield
  - All others keep their id.
- **Name effects:**
  - shimmer → glint
  - retro3d → extrude
  - rainbow → spectrum
  - flicker → neon
  - serif → editorial
  - script → signature
  - owner-flame → owner-molten
  - All others keep their id.
- **Page backgrounds:**
  - dots → dotmatrix
  - grid → blueprint
  - stripes → pinstripe
  - confetti → sparks
  - plasma stays plasma.
- **Shapes and accents:** unchanged.

## Customizer

- Same four tabs: Avatar (shape, frame, aura), Banner (border, effect), Name, Page (accent, background).
- Every option shows a live swatch, under the swatch rules above.
- Badges: ♪ for music-reactive, ◯ for round-only, ♛ for owner-only.
- Live preview on the profile is unchanged. Save, Cancel and Reset work as today.

## Tests

- **JS:** every catalog id appears in the C# whitelist and vice versa. Read `ProfileStyle.cs` in the test and compare.
- **JS and C#:** `LEGACY` maps every old id to an existing new id, and an old `avatarGear` value lands in `aura`.
- **JS:** `normalizeStyle` drops owner-only ids for non-owners and unknown ids to their defaults.
- **JS:** `musicLevel` returns zeros and stops its loop when it has no subscribers.
- **Manual:** check every option at 168, 88 and 44 px on the test site, in both theme tones and with reduced motion on.

## Left to the builder

- Exact gradients, timings and particle counts, held to the look-test standard.
- Which canvas effects share helper code.
- hu and zh label wording.
- The order of options within each group. Put the strongest pieces first.
- Whether a piece is CSS or canvas, as long as it follows the rendering rules.

## Release

This is the main piece of 1.3.0. The What's new entry lists the new frames, auras, music-reactive effects, the new banner, name and page options, and the extra shapes and colours.
