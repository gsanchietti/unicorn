# Fairy Town Step 7: Painting the Wall Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open a painted garden wall on the street. Inside, she colors line drawings from her bedroom wall with one finger:
- six framed pictures hang on the wall; a tap opens one big, in ink lines only;
- she picks a paint pot, then taps or drags over a part of the picture: it fills with that color in colored pencil;
- when every part has a color the picture "comes alive" and gives stars;
- her colors are saved, so the frames show her pictures next time.

**Architecture:**
- A new scene, `js/scenes/paint.js` (scene name `paint`).
- Its pictures come from a new `js/art-mural.js` (`window.Mural`). **Each picture is a list of named regions, each a `Path2D` built in code** in picture space (a 1000 x 1000 box), plus an ink layer drawn on top. Nothing is ever read back from a canvas: a tap is tested with `isPointInPath` against the paths.
- The colors of a picture are data (`{regionId: colorKey}`). The filled regions are drawn into an offscreen canvas **only when a color changes** (on a pointer event), never per frame. A frame only blits the fill canvas and the ink canvas.
- The pencil grain of a fill comes from one pre-rendered grain sheet per pot color, used as a pattern clipped to the region's path.
- A new street place, `wall`, with a `brush` sign.
- Same pattern as before:
  - the implementer builds the scene on placeholder pictures with a fixed API,
  - the Fable designer draws the six pictures,
  - the sound designer adds audio in parallel, in an isolated worktree.

**Tech Stack:** plain HTML/CSS/JS (classic scripts, Canvas 2D, `Path2D`). Tests use Node 22 `node:test` with `puppeteer-core`.

**Spec:** `docs/superpowers/specs/2026-11-22-fairy-town-design.md`, "Delivery order" step 7 (painting the wall), plus "Style", "Anti-goals" and "Constraints".

**Before starting:** the street work in progress on `js/art-town.js` and `js/scenes/street.js` must be committed. Task 1 changes both files.

## Global Constraints

- Every hard rule in `AGENTS.md` holds:
  - nothing to read; no game over; **no wrong answers** (any color on any region is fine, nothing is ever marked as wrong); points never subtracted;
  - one finger (only the first pointer down paints; others are ignored); every button at least `0.12 * M` across;
  - 60 fps: per frame only `drawImage`, transforms and one circle clip for the fill wipe; no `shadowBlur`, no filters, no grain, no region path fills per frame;
  - `file://` works: **no `getImageData`, no pixel flood fill, no pixel hit-test**; classic scripts;
  - audio only through `Core.snd`, storage only through `Core.load` / `Core.store`.
- **Sloppy taps:** a tap inside the picture's box that misses every region (on an ink line, in a gap, just outside) colors the nearest region, found by probing rings of points around the tap (see `Mural.hit`). Beyond the last ring nothing changes (a soft sparkle only).
- **Stars:** 3 per finished picture, through `Core.addStars`, exactly once per opening of a picture (a `paid` flag, cleared when a picture is opened from the frames). Nothing is given per region.
- **No undo.** She paints over a region with another pot, or cleans it with the sponge pot.
- **Big clean button (owner, 2026-12-01):** a large `clean` button (a bucket of water) wipes the whole picture at once with a splash. So a slip of the finger never erases a finished picture, it works by **press and hold for 1 s**: a ring fills around the button while held, and letting go early does nothing. Then all regions fade back to the wall (0.6 s, `snd('wipe')`, a water splash), `colors = {}` is saved, and she starts fresh. Stars already given stay.
- **Saved:** `bella.paintings`, written on pointer `up` when something changed and in `exit()`, never per frame and never per `move`. Read in try/catch; anything unexpected counts as unpainted.
- **Navigation:**
  - `paint` has `home: 'street'`, `clock: false`, `music: 'paint'`;
  - the street's new `wall` place opens it (`Core.go('paint')`);
  - coming back with `args.from === 'paint'`, Bella stands at the wall, and new stars make the jar pop up as after the other games;
  - `#home` always goes to the street; the `back` button on the canvas (a little frame) goes from a picture to the frames.
- **Characters:** Bella with Bongo stands small in a corner, at the flying-scale ppu (`Characters` keeps its 2 scales). No `Friends` are drawn (the mouse, the fox and Pagi in the pictures are line drawings of `Mural`), so the Friends cache rule doesn't apply.
- `sw.js`: add `js/art-mural.js` and `js/scenes/paint.js` to `FILES`; `VERSION` goes up at publish.
- `index.html`: `js/art-mural.js` after `js/art-house.js`; `js/scenes/paint.js` after `js/scenes/house.js`.
- Commits: conventional, ending with `Assisted-by: Claude Code:<model>`. Push only with the owner's OK.

## Review Focus

1. **Rapid taps and drags** on regions and pots: every region ends with the color of the last touch, the fill canvas is recomposed at most once per changed region, and finishing gives 3 stars once. Test: `rapid taps and drags paint once each`.
2. **Taps on ink lines, between two regions and just outside the picture:** exactly one region (a nearest one) changes; far outside, nothing changes; never an error. Test: `a tap on a line colors the nearest part`.
3. **Resize or rotation mid-picture:** every region keeps its color, the picture and the pots stay on screen, and a tap on a region's anchor still hits that region. Test: `resize keeps the colors`.
4. **Corrupt or old saved data** (`'x{'`, `'{"moon":5}'`, unknown picture, region or color ids, a 1 MB string): the frames open unpainted where the data is bad, valid entries survive, no error, and the next save is valid JSON. Test: `corrupt saved paintings are ignored`.
5. **Render cost with everything filled:** all six pictures fully colored, the frames and the open picture each stay under 8 ms per frame, and the recompose counter doesn't move while nothing is touched. Test: `paint: frames, painting and done, within the render budget`.

---

### Task 1: Paint scene, picture model, street place (implementer)

**Files:**
- Create: `js/scenes/paint.js`, and `js/art-mural.js` with **placeholder** pictures (simple round shapes with the right region ids; Task 2 replaces the bodies, not the API)
- Modify:
  - `js/art-town.js`: a placeholder `wall` sprite in `KINDS` and a `brush` sign in `drawSign` (Task 2 paints them);
  - `js/scenes/street.js`: the `wall` place, arriving at it, the jar pop-up after `paint`;
  - `index.html`, `sw.js` (`FILES` only), `README.md`, `AGENTS.md`.
- Test:
  - `tests/game.test.js`, plus a `playPaint(page)` helper in `tests/helpers.js`;
  - `tests/render.test.js` (paint shots and cost).

**Interfaces:**
- **`window.Mural`** (`js/art-mural.js`). Picture space is a 1000 x 1000 box, y down.
  - `Mural.PICS = ['moon', 'mushroom', 'balloon', 'house', 'fox', 'pagi']`.
  - `Mural.COLORS = [{id, fill, deep}]`, 9 pots, ids `roof`, `orange`, `moon`, `leaf`, `river`, `cloud`, `mushroom`, `plum` (from `Art.PAL`) and `wood` (a warm brown, `#b9772a`); `deep` is the grain color. `Mural.RAINBOW = ['roof', 'orange', 'moon', 'leaf', 'river', 'plum']`.
  - `Mural.regions(pic) -> [{id, path, at: [x, y], box: {x, y, w, h}}]`, in paint order (later ones lie on top). `path` is a `Path2D` in picture space; it may have several subpaths (all the windows are one region). `at` is a point well inside the visible part of the region: tests and the tap hint use it.
  - `Mural.hit(pic, x, y, loose) -> id | null`, in picture space. The topmost region whose path contains the point. If none and `loose`: probe 8 points on rings of radius 30, 60 and 90; on the first ring with a hit, the region with the most hits (ties: the topmost). Uses `isPointInPath(path, x, y)` on one private 1 x 1 canvas.
  - `Mural.build(S, DPR)`: (re)builds the ink layers for a picture drawn `S` CSS px across, and the grain sheets. A no-op at the cached `S` and `DPR`.
  - `Mural.ink(pic) -> {c, w, h}`: the ink outlines and the fixed details (eyes, ladder rungs, strings, dotted trims) at `S`, transparent elsewhere. Built on first use, cached per picture.
  - `Mural.paint(g, pic, colors, x, y, size)`: draws the wall-cream paper and every colored region (`colors[id]` a color id, or missing) into `g`, at any size. For each region: `save`, `translate`/`scale`, `clip(path)`, fill its `box` with the flat color, then with the color's grain pattern, `restore`. Called only when a color changes or a thumbnail is made.
  - `Mural.thumb(pic, colors, size) -> canvas`: paper, fills and ink at a small size; the scene caches the six and remakes one only when that picture changed.
  - `Mural.pot(id) -> {c, w, h}`: the pot button's sprite (`color:<id>`, `rainbow`, `sponge`, `back`), centered.
- **Grain:** per pot color one sheet (flat color, then `Art.pencil(sheet, deep, seed)`), made on first use and kept as a `CanvasPattern`. The sheet's size is a whole multiple of Art's grain tile so it repeats without a seam; if that can't be had from `Art`'s public API, use one `S` x `S` sheet per color instead.
- **Scene state and flow** (`st.mode`):
  - `pick`: the six frames (thumbnails) on the cream wall, 2 x 3 in portrait, 3 x 2 in landscape, each at least `0.26 M` across; a finished picture has a small star on its frame. A tap on a frame: `snd('rustle')`, the picture opens (0.4 s zoom from its frame; instant with reduced motion) → `paint`.
  - `paint`: the picture `S` across, the pots, the `back` button.
    - Pots: `color:*` (9), `rainbow`, `sponge`, plus the separate `clean` button (hold 1 s, see Global Constraints); the tool starts on `color:mushroom`. A tap on a pot selects it (`snd('plop')`, the pot hops and stays raised).
    - Pointer `down` in the picture's box: `Mural.hit(pic, x, y, true)`. Pointer `move` of the same finger: `Mural.hit(pic, x, y, false)` (no nearest-region guess while dragging), and only when the region differs from the last one this stroke touched.
    - A hit sets `colors[id]`: the pot's color; for `rainbow` the next of `Mural.RAINBOW` (one step per region painted); for `sponge` it is deleted. If the value didn't change nothing else happens. Otherwise: the back fill canvas is recomposed with `Mural.paint` (`st.composes++`), the new fill spreads from the finger in a growing circle (0.35 s; instant with reduced motion), `snd('brush', colorIndex)` or `snd('wipe')`, a few sparkles in the color, Bella's horn glows.
    - When every region has a color and `paid` is not set: → `done`.
    - After 5 s idle `Art.drawTapHint` shows on an unpainted region's `at` (on the `back` button when the picture is full); any `down` hides it.
  - `done` (3 s): the picture sways and pulses a little (a transform of the two blits), sparkles, confetti, `fanfare`, `say('bravissima')` or `say('chebello')` in turn, `Core.addStars(3)` once (`paid = true`), 3 stars fly to the star row at the top left, Bella is `happy`. Then → `paint`: she can go on recoloring. Taps during `done` still paint.
  - `back` (in `paint` or `done`): saves, remakes that thumbnail, → `pick`.
  - `off` while away. `enter()` always starts in `pick`.
- **Layout** (`u = Math.min(M, 0.9 * H)`):
  - portrait: `S = Math.min(0.92 * W, 0.5 * H)`, the picture's top at `0.12 H`; below it two rows of 6 buttons (11 pots and `back`), each `Math.max(0.12 * M, Math.min(W / 6.4, 0.16 * M))` across; Bella `Math.min(0.3 * u, 0.2 * H)` tall at the bottom left;
  - landscape (`W / H > 1.2`): `S = Math.min(0.8 * H, 0.42 * W)`, centered at `0.4 W`; the 12 buttons in a 4 x 3 grid to its right, below the home and mute buttons; Bella at the left;
  - the picture and every button stay fully on screen.
- **Storage** `bella.paintings`: JSON `{"<pic>": {"<regionId>": "<colorId>", ...}, ...}`; only painted regions are listed. On load, keep only known pictures, regions and color ids; anything else (not an object, a parse error) is dropped silently.
- **Street:**
  - six places at `0.10, 0.26, 0.42, 0.58, 0.74, 0.90` of `worldW`: `square`, `gate`, `house`, `wall`, `bakery`, `pond`; `worldW = Math.max(4.8 * W, 6.6 * M)` so the spacing in px stays as it is today; Bella starts at `0.18`; the life pieces move with their neighbors;
  - `wall`: sign `brush`, `snd('sparkle')`, `say('dipingiamo')`, `Core.go('paint')`.
- **Debug hook** `window.__bella.paint`:
  - `st`: `{mode, pic, tool, colors, filled, total, paid, finished, composes, enters, hint}` (`colors` is the open picture's map; `finished` counts pictures finished since load);
  - `frames()`: `[{pic, x, y, r, full}]` on screen;
  - `buttons()`: `[{id, x, y, r}]` shown now;
  - `picRect()`: `{x, y, s}` on screen, or `null` in `pick`;
  - `regions()`: `[{id, x, y, color}]`, each region's `at` on screen;
  - `hit(x, y)`: the region id a tap there would paint (screen coordinates, loose), or `null`;
  - `open(pic)`: same as a tap on that frame, without the zoom;
  - `saved()`: the parsed `bella.paintings` as the scene holds it.
- **Test helper** `playPaint(page, pic)`: `tapPlay`, wait for `street`, call `__bella.street.enter('wall')`, wait for scene `paint` and mode `pick`; with `pic`, call `open(pic)` and wait for mode `paint`.

- [ ] **Step 1: Write the failing tests** (both sizes unless noted):
  - `the painted wall opens from the street`: `playPaint`. `#home` is visible, 6 frames each with `r >= 0.13 * M`; `goHome()` lands at the wall (`|st.x - wall.x| < 0.05 * worldW()`).
  - `a tap on a frame opens the picture, back returns`: tap `frames()[0]`: mode `paint`, `picRect()` inside the screen, 12 buttons each `r >= 0.06 * M` and inside the screen. Tap `back`: mode `pick`.
  - `a pot and a tap color a part`: tap `color:river`, tap a region's point: that region's `color === 'river'`, `composes` grew by 1, `Core.stars()` unchanged. Tap it again: `composes` unchanged.
  - `any color goes anywhere`: for each of the 9 colors, paint the same region: it takes each one, no errors.
  - `the rainbow pot steps through its colors`: paint 3 regions with `rainbow`: three different colors, each in `Mural.RAINBOW`.
  - `holding the clean button wipes the picture`: paint 3 regions, press `clean` for 0.5 s and release: nothing changed. Press it for 1.2 s: every region `null`, `bella.paintings[pic]` is `{}`, stars unchanged.
  - `the sponge cleans a part`: paint, then sponge it: `color` is `null`, `filled` went down by 1, stars unchanged.
  - `a drag paints the parts it crosses`: pointer down on one region's point, move in steps to two others, up: all three have the color; `composes` grew by 3.
  - `a second finger does nothing`: finger 1 down on a region, finger 2 down on another: only the first is painted.
  - `a full picture gives three stars once` (portrait): paint every region: mode `done`, `Core.stars()` grew by 3; within 4 s mode `paint`; recolor one region and sponge-and-refill another: stars unchanged.
  - `the pictures are saved and come back`: paint 2 regions, `goHome()`, reload, `playPaint(page, pic)`: the same 2 colors; `saved()` lists only them.
  - `every part can be hit` (portrait, all 6 pictures, in the page): for every region `Mural.hit(pic, at[0], at[1], false) === id`; the 8 points at 35 units around `at` hit it too; every picture has 6 to 12 regions; ids are unique.
  - The Review Focus tests: `rapid taps and drags paint once each` (40 synthetic downs, moves and ups in one second over regions and pots, then finish the picture: stars +3 exactly, colors match the last touch per region, `composes` at most the number of changes); `a tap on a line colors the nearest part` (tap the midpoint between two neighbors' points when `hit()` there with `loose` off is `null`, or else a point on a region's box edge; then a tap at the picture box's corner region-free by more than 90 units changes nothing); `resize keeps the colors` (paint 3, switch 390x844 ↔ 844x390: the same `colors`, `picRect()` and buttons on screen, a tap on a 4th region's new point paints it); `corrupt saved paintings are ignored` (each bad value from Review Focus 4 set before load; one value mixes a valid region with bad ones and the valid one survives).
  - `tests/render.test.js`: `paint: frames, painting and done, within the render budget` (all 6 pictures fully colored through storage; shots `paint-frames`, `paint-open`, `paint-done`; cost under 8 ms in `pick` and in `paint`; `composes` unchanged over 1 s idle); `paint, phone landscape` (`paint-landscape`); the street shots now show the wall.
  - **Changes to existing tests:** any test that reads fixed place fractions or the start `0.22`; the service worker file list.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd tests && npm test`. Expected: all pass, with no console errors.
- [ ] **Step 5: Docs.**
  - `README.md`: how to paint.
  - `AGENTS.md`: file map, script order, the paint section, the hook, `bella.paintings`, the six street places, `playPaint`.
- [ ] **Step 6: Commit** `feat: painting the wall`.

### Task 2: The six pictures, the pots and the wall in the mural style (Fable designer)

**Files:**
- Modify: `js/art-mural.js` (replace the placeholder bodies); in `js/art-town.js` only the `wall` sprite (day and night) and the `brush` sign.
- Reference: `assets/photos/ref/mural-moon.jpg`, `mural-mushrooms.jpg`, `mural-mouse-balloon.jpg`, `mural-house.jpg` (the house, the fox with balloons), `mural-pagi.jpg`; the street's own house, bakery, fox and mouse balloon (`docs/superpowers/review/step2/town.jpg`), so the pictures read as the same world.
- Test: `tests/render.test.js` adds a sheet `tests/out/paint-sheet.png`: every picture three times (ink only; every region in a different pot color, with its `at` marked; colored as on the mural), plus the 12 buttons and the street wall by day and by night.

**Interfaces:** the `Mural` API exactly as in Task 1. `every part can be hit` must stay green: it is the art contract. The paint render stays under 8 ms.

**What it looks like:**
- Line drawings as on the wall: dark, slightly uneven ink (`Art.ink`), round shapes, smiling faces, nothing sharp. Unpainted, a picture is ink on the cream wall, and it must already read clearly.
- Regions are **big and closed**, with 6 to 12 per picture. Small repeated things are one region. Thin things (the ladder, balloon strings) are either one fat region or fixed ink details. Suggested regions:
  - `moon` (8): `crescent`, `ladder`, `cloudTop`, `cloudBig`, `cloudLeft`, `stars`, `starBig`, `balloons`;
  - `mushroom` (10): `cap`, `gills`, `stem`, `door`, `windows`, `littleCap`, `littleStem`, `bell`, `leaves`, `path`;
  - `balloon` (8): `envelope`, `patch`, `basket`, `mouse`, `ears`, `scarf`, `cloud`, `sun`;
  - `house` (11): `wall`, `roof`, `tower`, `towerRoof`, `door`, `windows`, `crown`, `trunk`, `bush`, `river`, `grass`;
  - `fox` (9): `body`, `tail`, `chest`, `ears`, `balloonA`, `balloonB`, `balloonC`, `scarf`, `cloud`;
  - `pagi` (9): `body`, `ears`, `muzzle`, `collar`, `bee`, `wings`, `flower`, `hill`, `ball`.
- Eyes, noses, smiles and white dotted trims are fixed details in the ink layer, so a face never disappears under a dark color.
- The fill: flat color plus the pencil grain, a little lighter toward the region's edge if it stays cheap (it is drawn once per change).
- Pots: round paint pots with the color brimming over, an ink outline; the rainbow pot with striped paint; the sponge as `Art.drawSponge`; `back` as a small frame with a picture; `clean` as a big bucket of water with a splash.
- The street wall: a low cream garden wall with round stones on top, a painted flower or two, a pot and a brush leaning on it; lit softly at night. Its sign: a brush with a drop of paint.

- [ ] **Step 1: Add** the sheet. Run it on the placeholders.
- [ ] **Step 2: Draw.** Compare with the mural photos; check every region's `at` and the unpainted look.
- [ ] **Step 3: Run** `cd tests && npm test`. Expected: all pass.
- [ ] **Step 4: Save** `docs/superpowers/review/step7/` (`paint-sheet.jpg`, `paint-frames.jpg`, `paint-open.jpg`, `paint-done.jpg`, `paint-landscape.jpg`, `street-wall.jpg`).
- [ ] **Step 5: Commit** `feat: draw the wall pictures and the paint pots`.

### Task 3: Painting music, sounds and voices (sound designer, isolated worktree, in parallel with Task 1)

**Files:** `js/audio.js`, `tests/audio.test.js` only. The controller adds the README and AGENTS lines.

**Interfaces:** the calls from Task 1:
- `setPlace('paint')`: a calm, dreamy day song (soft glockenspiel and a slow plucked bass, about 84 bpm), in the same family. The night lullaby stays shared.
- `brush(n)`: a soft wet brush swish, about 0.25 s, its pitch picked by `n` (0..8, the pot's index) so each color has its own note of one pentatonic scale; rate-limited to 8/s.
- `wipe()`: a soft sponge squeak, about 0.2 s, rate-limited to 6/s.
- Voices `dipingiamo: 'Dipingiamo!'` and `chebello: 'Che bello!'` in `VOICE_TEXT` (not `RECORDED`).
- The existing `plop` (pot), `rustle` (a picture opens), `sparkle`, `fanfare`, `star` and `bravissima` are reused.

- [ ] Write the tests (the functions exist and never throw, the rate limits, the song switches within 2 bars, the voices are present, the click test). Implement. Run `node --test audio.test.js`. Commit `feat: add the painting song, brush and sponge sounds`.

### Task 4: Publish step 7 to the preview (controller)

- [ ] Bump `VERSION`, check `FILES`, run `npm test`, commit.
- [ ] Run `tools/publish-preview.sh . .worktrees/main`, then commit on `main`.
- [ ] Ask the owner, then push both. Check the Pages build, that `/` is unchanged, and paint one part on `/next/`.
- [ ] Stop for the owner's review.

## Open questions for the owner (with defaults, so work isn't blocked)

- **A way to wipe a whole picture at once.** Owner (2026-12-01): yes, a big clean button. Ruled: press and hold 1 s, so a slip never erases a picture.
- **Her pictures on the street.** Owner (2026-12-01): not now; the frames inside the place are the gallery. Later the street's wall could show her last picture.
- **Stars for a picture finished again.** Owner (2026-12-01): yes, 3 each time it is opened and filled completely, as every cake is loved in the bakery.
