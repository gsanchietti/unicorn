# AGENTS.md

Read this before changing anything in this repo. It holds what earlier sessions learned.

## Project and audience

"Bella e Bongo" is a gentle browser game for the owner's 5-year-old daughter.
Bella, a pink/mauve unicorn toy, flies with Bongo, a cream teddy, on her back and collects stars.

- Live site: https://gsanchietti.github.io/unicorn/ (GitHub Pages, built from `main`, path `/`).
- Repo: `git@github.com:gsanchietti/unicorn.git`. License: GPL-3.0 (`LICENSE`).
- The real toys are in `assets/photos/` (`bella.jpg`, `bongo.jpg`). `assets/bella.png` and `assets/bongo.png` are cut-outs used only as drawing references. The game does not load them.

## Hard rules (never change these)

- **Nothing for the child to read.** Use icons, sounds and voice only. The HTML name `#title` ("Bella e Bongo") on the start page is for parents.
- **No game over, no lives, and points are never subtracted.**
- **One-touch control:** hold to fly up, release to float down. Touch-first pointer events that also work with a mouse. Large touch targets. (The street's quick-tap jump is an extra on the street only; flying stays one-touch.)
- **60 fps on phones.** Pre-render anything expensive into offscreen canvases. Per frame there is no `shadowBlur` and no canvas filters.
- **Respect `prefers-reduced-motion`.** Keep the mute button (`#mute`).
- **Plain HTML/CSS/JS:** no build step, no ES modules (classic `<script>` tags that define `window.*` globals), no npm dependencies at runtime.
- **It must work from `file://`.** So: no `fetch()` of local files, and no `getImageData` on canvases (they can be tainted). The service worker registers only over http(s), and the game must work without it.
- **Audio must never break the game.** The core and the scenes call audio only through `Core.snd(name, ...)`, which wraps everything in try/catch.
- **Every `localStorage` access is inside try/catch** (private mode can throw).
- **Style (the bedroom-wall mural):** dark slightly uneven ink outlines (`Art.ink`), colored-pencil fill with a visible grain (`Art.pencil`), the mural palette on a cream wall (`Art.PAL`: wall, river, leaf, roof, orange, mushroom, plum, cloud, moon, star, ink), round shapes only, nothing sharp or scary, big glowing pulsing stars. The old pastel keys of `Art.PAL` still exist but the look is the mural.
- **The characters must look like the real toys and must smile.** The owner rejected "grumpy" faces.

## Run and test

```sh
xdg-open index.html                  # works straight from file://
python3 -m http.server 8000          # needed to test the service worker / phone on the LAN
```

**Test before saying something works.** Run the automated tests, then check by eye when needed:

```sh
cd tests && npm install && npm test   # headless system Chrome (CHROME_PATH to override), a few minutes
```

`tests/helpers.js` has the static server and page helpers (`openGame(browser, {w, h, url, init})`: `init` runs before any game script through `evaluateOnNewDocument`, e.g. to stub the Fullscreen API; `playStars(page)` goes start page → street → sky gate → star game, flying; `playBakery(page)` goes start page → street → bakery door, until the first friend sits and the shape buttons are up; `playPond(page)` goes start page → street → pond, flying; `playHouse(page)` goes start page → street → house door, until the friends have hidden and mode is `seek`; `playPaint(page, pic)` goes start page → street → the wall, until the frames are up (mode `pick`) and the fade is over, and with `pic` opens that picture (mode `paint`)); `tests/game.test.js` plays the game through the `window.__bella` hook at 390x844 and 844x390 and asserts no console errors. `tests/render.test.js` saves a screenshot of every look (day, sunset, night, wash, milestone, cloud hop `fly-cloud-hop`, character sheet, start page, street day/night/landscape/jar/jar-physics/jar-pop, street with Pagi and the bee `street-pagi` / `street-pagi-night`, the six pictures unpainted and painted with the pots `mural-sheet`, bakery pick/decorate/eat/landscape, pond day/night/catch/landscape, house seek/peek/party/landscape, paint frames/open/done/landscape (`paint-frames`, `paint-open`, `paint-done`, `paint-frames-landscape`, `paint-landscape`), `street-wall` / `street-wall-night`, the pond sheet `pond-sheet`, `house-sheet` (every hiding spot with each friend at hide and at peek, with the measured cover), the octopus sheet `octopus`) to `tests/out/` (git-ignored; `RENDER_OUT` overrides the folder) and checks the render budget (average canvas cost per frame, `BUDGET_MS`). Look at those screenshots by eye after any art change.

The test `live game and preview stay separate` serves the `main` worktree with `next/` inside. It looks for it at `.worktrees/main` (or `MAIN_WORKTREE`) and is skipped, with a message, if that folder is missing. `tests/render.test.js` saves a screenshot of every look to `tests/out/` (git-ignored; look at them after any art change) and asserts the canvas render cost stays under 8 ms per frame (`__bella.frameMs()`).

Other ways:

1. **Ad-hoc puppeteer-core + headless system Chrome.** puppeteer-core is not a repo dependency, so install it in a scratch folder (`npm i puppeteer-core`). Use `puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--autoplay-policy=no-user-gesture-required'] })`.
   - Sizes used so far: phone 390x844 and 844x390 (DPR 3, `hasTouch`, `isMobile`), tablet 1024x768 and 768x1024 (DPR 2).
   - Collect `console` errors and warnings, `pageerror` and `requestfailed`. The expected result is an empty list.
   - Full play-through:
     1. Tap the play button. It is at `(W/2, 0.65*H)` with radius `0.14*min(W,H)` (`playButton()` in `js/scenes/title.js`). Taps elsewhere on the start page do nothing. It leads to the street.
     2. On the street, hold the left or right half and check that `__bella.street.st.x` moves. Call `__bella.street.enter('gate')` (or tap the gate at `sx, sy` from `__bella.street.places()`) to enter the star game.
     3. Hold, and check that `__bella.stars.st.hero.y` goes down; release, and check that it goes up.
     4. Set `__bella.stars.st.sinceWash = 15` to get the mud cloud, then wait for mode `wash`.
     5. Rub by dispatching `PointerEvent`s on `#game`, or call `__bella.stars.cleanAll()`. Check the +5 bonus.
     6. Call `__bella.stars.addPoints(24)` to trigger a milestone. Reload and check `bella.best` and `bella.stars`.
     7. Back on the street, call `__bella.street.enter('bakery')`, wait for `__bella.bakery.st.mode === 'pick'`, tap a `shape:*` button from `__bella.bakery.buttons()`, rub across `__bella.bakery.cakeRect()`, tap `top:*` then the cake, tap `serve` (or the center of `friendRect()`), and check `Core.stars()` grew by 3 (5 with the wish topping) and `bella.cakes`.
2. **The owner's real Chrome** through the Claude-in-Chrome extension (allowed). Use it for real fps and for the live site. If your test plays leave a `bella.best`, `bella.stars` or `bella.cakes` in that browser, remove them afterwards. Leave `bella.muted` alone: the owner may have set it.

**Debug hook `window.__bella`:**
- `scene()`: the current scene name (`'title'`, `'street'`, `'bakery'`, `'pond'`, `'house'`, `'paint'`, `'stars'`).
- `goHome()`: same as a click on `#home` (goes to the scene's `home`, one level back, with the fade).
- `street`: `st` (`{x, camX, target, walking, dir, jarShow, jiggle, jarPop, jumpT, jumps}`: Bella's world x, the camera's left edge, the place she walks to or `null`, ..., the seconds left of the after-game jar pop-up, the seconds into the jump (0 on the ground), the jumps so far), `places()` (`[{kind, x, sx, sy, r, sign}]`: world x, screen center and radius of each tap target, its sign picture or `undefined`), `hero()` (`{x, y, h}`: Bella's box on screen now, center and height, the jump included), `worldW()`, `enter(kind)` (same as a tap on that place: `'square'`, `'gate'`, `'house'`, `'wall'`, `'bakery'`, `'pond'`), `pop()` (`{x, y, h, s}` of the after-game jar: middle, height, scale; `null` when hidden), `jar()` (`{count, steps, bodies, ms}`: bodies in the jar world, its substeps so far, `[{x, y, a, big}]` in jar space, the average cost of one `step()` call in ms).
- `bakery`: `st` (`{mode, mt, friend, wish, shape, tool, toppings, creamDabs, served, enters, saved}`: the mode and seconds in it, the friend's kind, the wished topping, the cake's shape, the selected button id, `[{k, x, y, a}]` in cake space 0..1, cream stamps so far, cakes served since load, `enter()` calls, cakes in the window), `buttons()` (`[{id, x, y, r}]` shown now: `shape:*` in `pick`; `cream:*`, `top:*`, `serve` in `decorate`), `cakeRect()` (`{x, y, w, h}` on screen, or `null`), `friendRect()` (`{x, y, w, h}` on screen, or `null` while away), `friendH()` (the friend height `Friends` has cached now); `st.hint` is true while the tap hint shows.
- `pond`: `st` (`{mode, caught, bubbles, octos, held, enters, party, hero, spawnT, ...}`: `bubbles` is `[{x, y, r}]`, `octos` is `[{x, y, r, side, flip, age, state}]` with `state` `'swim'|'caught'|'up'`; `party` > 0 while the every-10 party runs; set `spawnT` huge to stop new octopuses), `spawnOcto(x, y)` (returns the octopus; no `x`: it swims in from the right edge; no `y`: it rests on the water), `shoot()` (a bubble from the horn now, no 0.25 s wait), `horn()` (`{x, y}` on screen), `nursery()` (`{x, y, w, h}`, the nursery's box), `overlap()` (the bubbles' summed overlap in px), `friendH()`, `octoH()` (the sizes `Friends` has cached now).
- `house`: `st` (`{mode, found, inRow, wait, round, enters, scurrying}`; tests may set `wait` and `inRow`), `spots()` (`[{id, kind, x, y, r, friend, peek, peekT, state, wig}]`: the tap center and radius on screen; `friend` is the kind hiding (or running) there or `null`; `state` `'hidden'|'peek'|'scurry'|null`), `peek(id)` (that spot's hiding friend peeks now; `true` when it took), `layout()` (the pieces' kinds in slot order now: back row, then front row, or the one row), `friendH()`, `octoH()`.
- `paint`: `st` (`{mode, pic, tool, colors, filled, total, paid, finished, composes, enters, hint}`: `colors` is the open picture's `{regionId: colorId}`, `finished` counts pictures finished since load, `composes` counts recomposes of the fill canvas), `frames()` (`[{pic, x, y, r, full}]` on screen), `buttons()` (`[{id, x, y, r}]` shown now: `color:*`, `rainbow`, `sponge`, `back`, `clean`), `picRect()` (`{x, y, s}`, or `null` in `pick`), `regions()` (`[{id, x, y, color}]`: each region's `at` on screen), `hit(x, y)` (the region a tap there would paint, or `null`), `open(pic)` (a tap on that frame without the zoom), `saved()` (the parsed `bella.paintings` the scene holds).
- `stars`: `st` (the star game state; `st.mode`, `st.score`, `st.best`, `st.hero`, `st.held` = a finger is down now), `pose`, `addPoints(n)`, `getDirty()` (mud amounts), `cleanAll()`, `speedK()`, `enters` (count of `enter()` calls), `st.hops` (cloud hops so far), `heroLimits()` (`{top, bottom}` for Bella's center), `body()` (her body circle `{x, y, r}`), `cloudAt(x, y)` (a cloud there now), `overlap()` (the wash bubbles' summed overlap in px).
- `setTime('day'|'sunset'|'night'|'sunrise')`.

Not yet tested on a real phone or tablet. The `visibilitychange` pause and two-finger touch are covered only by the headless tests (synthetic events).

## Architecture and file map

Script order in `index.html` matters: `js/art.js`, `js/vendor/matter.min.js`, `js/physics.js`, `js/art-town.js`, `js/art-bakery.js`, `js/art-pond.js`, `js/art-house.js`, `js/art-mural.js`, `js/characters.js`, `js/friends.js`, `js/audio.js`, `js/core.js`, `js/backdrop.js`, `js/scenes/title.js`, `js/scenes/street.js`, `js/scenes/bakery.js`, `js/scenes/pond.js`, `js/scenes/house.js`, `js/scenes/paint.js`, `js/scenes/stars.js`, then an inline `Core.start('title')`. Each file starts with a header comment that describes its API. Read it first.

| File | Global | What it does |
|---|---|---|
| `js/art.js` | `window.Art` | Ink-and-pencil sprites and backgrounds in the bedroom-wall mural style, pre-rendered to canvases (`starSprite`, `cloudSprite`, `bubbleSprite`, `paintSky`, `paintSunsetSky`, `paintNightSky`, `paintHills`, `makeSplotch`/`drawSplotch`, `drawRainbow`, `drawSponge`, `drawPlayButton`, `drawMedal`, `drawMoon`, ...). `ink` and `pencil` are the two style helpers (also for the characters). `PAL` is the palette. |
| `js/vendor/matter.min.js` | `window.Matter` | Matter.js 0.19.0 (MIT, `js/vendor/LICENSE-matter.txt`), vendored as is, a classic UMD script. Used only for the star jar. |
| `js/physics.js` | `window.Phys` | `jar.create(seedTotal, hooks)` (the star jar's Matter world in jar space), `spring(k, damp)` (a damped spring), `separate(circles, iterations)` (pushes overlapping circles apart). |
| `js/art-town.js` | `window.Town` | The street's painted pieces, pre-rendered per size: `build(M, DPR)`, `KINDS` (`square`, `gate`, `house`, `bakery`, `pond`, `tree`, `bush`, `flowers`, `clothesline`, `fox`, `pagi`), `sprite(kind, night)` (anchored at bottom center; `pagi` is Pagi sitting, facing left, the same drawing as `Friends`' Pagi painted flat at the street's scale), `lifeSprite(kind)` (centered: `mouseBalloon`, `butterfly`, `bee`), `groundTile()`, `drawJar(g, x, y, h, total, jiggle, bodies)` (with `bodies` from `Phys.jar`, the cached jar back, the stars, the cached glass front), `drawSign(g, x, y, r, kind, t)`. Painted in the mural style. |
| `js/art-bakery.js` | `window.Bakery` | The bakery's painted pieces, pre-rendered per size: `build(u, DPR)`, `COUNTER`, `room(W, H, night)`, `windowRect(W, H)`, `sprite(kind)` (`counter`, `oven`, `stool`, `bell`, `wishBubble`), `cakeBase(shape)` (with `clip(g)` in its pixel space), `creamStamp(color)`, `topping(kind)`, `icon(id)`. Painted in the mural style; the header fixes sizes and anchors. |
| `js/art-pond.js` | `window.Pond` | The pond's painted pieces, pre-rendered per size: `build(u, DPR)`, `waterTile()` (top edge = waterline), `sprite(kind, night)` (`lily`, `lilyFlower`, `reeds`, `rock`; bottom center), `nursery()` (centered), `bubble(r)` (`{c, r}`, at most 4 sizes cached). Painted in the mural style; the header fixes sizes and anchors. |
| `js/art-house.js` | `window.House` | The house's painted pieces, pre-rendered per size: `build(u, DPR)`, `SPOTS` (8 hiding places), `floorY(W, H)`, `room(W, H)`, `spot(kind)` (`{back, front, hide}`: back and front bottom-centered, the friend drawn between them at `hide`; a peek raises the friend by `PEEK_UP` = 0.6 of `hide.h` in `js/scenes/house.js`), `door(W, H)` (the painted door Bella stands at; it repeats three numbers from the scene's `layout()`). Painted in the mural style; the header fixes sizes and anchors. |
| `js/art-mural.js` | `window.Mural` | The painted wall's six pictures and its buttons: `PICS`, `COLORS` (9 pots), `RAINBOW`, `regions(pic)` (`[{id, path: Path2D, at, box}]` in a 1000 x 1000 picture space, paint order), `hit(pic, x, y, loose)` (`isPointInPath`, then rings of 30/60/90 when loose), `build(S, DPR)`, `ink(pic)`, `paint(g, pic, colors, x, y, size)`, `thumb(pic, colors, size)`, `pot(id)`. Painted in the mural style (line art from the mural photos, big child-sized regions); the header fixes the API. |
| `js/characters.js` | `window.Characters` | Puppet rig for Bella and Bongo, drawn in code. |
| `js/friends.js` | `window.Friends` | The bakery's friends (husky, Pagi, mouse, lizard): `KINDS`, `build(h, DPR)`, `draw(g, kind, x, y, {t, state, p})`, bottom center, facing left. The pond's octopus (not in `KINDS`): `buildOctopus(h, DPR)`, `octopus(g, x, y, {t, side, flip, giggle})`, centered. One size of each is cached; `build` / `buildOctopus` do nothing at the cached `h` and `DPR`, and `built()` returns the cached sizes. |
| `js/audio.js` | `window.Sound` | All sound synthesized with Web Audio, plus Italian voice cues. |
| `js/core.js` | `window.Core` | Canvas, size/DPR, rAF loop, pointers, `#mute` and `#home`, full screen, `visibilitychange` pause, save data, scene switching with a fade. |
| `js/backdrop.js` | `window.Backdrop` | Sky, hills, far clouds, moon, twinkles, fireflies and the day/night cycle, shared by every place. `cloudsOnScreen(scrollX)` (`[{i, x, y, r, s}]`, the far clouds on screen with their squish) and `squish(i)` (kicks that cloud's jelly spring). |
| `js/scenes/title.js` | (registers `title`) | Start page: hero, play button, best-score medals. |
| `js/scenes/street.js` | (registers `street`) | The street, the hub: Bella trots left and right, the sky gate into the star game, the star jar on the town square, the bakery door, the pond, the house door, life (fox, clothesline, Pagi and the bee, mouse balloon, butterflies). |
| `js/scenes/pond.js` | (registers `pond`) | The bubble pond: Bella flies over the river, bubbles leave her horn, octopuses flip red in them and float up to the nursery cloud, stars. |
| `js/scenes/house.js` | (registers `house`) | The house: hide and seek with the five friends behind 8 pieces of furniture, peeking, scurrying, stars, the party. |
| `js/scenes/paint.js` | (registers `paint`) | The painted wall: six frames, a picture opens, paint pots, rainbow, sponge, the hold-to-clean bucket, stars, saved colors. |
| `js/scenes/bakery.js` | (registers `bakery`) | The bakery: a friend's visit, picking a cake, cream and toppings, giving the cake, eating, stars, the saved cakes in the window. |
| `js/scenes/stars.js` | (registers `stars`) | The star game: modes, scoring, mud and washing, score bar. |
| `index.html`, `style.css` | | Page shell: `canvas#game`, `.paper` painted-wall overlay (SVG feTurbulence, multiply), `#title`, `#home`, `#fullscreen`, `#mute`, the `Bella Title` @font-face. |
| `sw.js`, `manifest.webmanifest` | | Offline play and install to the home screen. |
| `tools/icons.html` | | Renders app icons from the game's own art. |
| `tools/cutout.py` | | Background removal for new photos. |
| `assets/fonts/title.woff2`, `OFL.txt` | | Title font (subset of Comfortaa Bold, renamed). |
| `assets/icons/` | | `favicon-16/32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`. |

### characters.js
- The rig frame is `Characters.W x H` (1000 x 1100 rig units).
- `Characters.draw(g, pose, pxPerUnit)`. Pose fields:
  - `t`: time.
  - `run`: gallop, 0..1.
  - `wave`, `happy`.
  - `look`.
  - `glow`: horn and butterfly flash.
  - `face`: `undefined` lets Bongo turn to the player every few seconds; `0` is profile; `1` is front.
- `Characters.prerender(ppu)` caches part sprites for the **2 most recent** scales only. The star game passes just two fixed values, `S.ppuFly` and `S.ppuWash`, and the start page and the street draw at the same flying scale, so the cache is never rebuilt mid-game. Do not pass a continuously changing scale.
- `Characters.anchors`: rest-pose points used to place mud (`bellaHind`, `bellaBelly`, `bellaChest`, `bellaNeck`, `bellaCheek`, `bellaLegBack`, `bellaLegFront`, `bongoCheek`, `bongoTummy`, `bongoArm`, `body`).
- Authoring spaces: Bella is drawn in "bella.png space" (657x700) and mapped into the rig with `R()`; Bongo is drawn in "bongo.png space" (519x700) and mapped with `B()`.
- Bella's horn and butterfly color-cycle like toy lights (`GLOW_STEPS = 24`) and flash on each star. Bongo wears blue crocheted overalls, has a small rabbit-like pom-pom tail, rides in profile and turns his face now and then.
- Bella's legs are jointed: upper leg, round knee (front) or hock (hind), cannon, fetlock, hoof. Each leg is still one path, so joints show no seams. Knee roundness is tuned by `knee` / `kneeOff` in `SHAPE_FRONT` / `SHAPE_HIND`; the joint angles come from `legPose`.

### audio.js
- API: `init`, `isMuted`, `setMuted`, `toggleMute`, `star(n)`, `bubble`, `boing`, `splat`, `fanfare`, `sparkle`, `clipClop`, `door`, `ding`, `squish` (rate-limited 0.15 s), `clink` (a star lands in the jar, rate-limited 8/s), `jarPop` (the after-game jar appears), `plop`, `bell`, `munch`, `pop` (not rate-limited: the pond calls it at most every 0.1 s), `flip`, `giggle`, `rustle` (rate-limited 4/s), `scurry`, `brush(n)` (a wet brush swish, n 0..8 is the pot, one pentatonic note each, rate-limited 8/s), `wipe` (a soft sponge squeak, rate-limited 6/s), `say(key)`, `setMood('day'|'night')`, `getMood`, `setPlace('street'|'bakery'|'pond'|'house'|'paint'|'stars')`, `suspend`, `resume`. Keys starting with `_` are test hooks.
- Music: each place has several songs and picks one at random (never the same twice in a row; when a song ends, another song of the same place follows, crossfading at a bar line). Star game: the marimba day song (124 bpm) plus two generated marimba songs. Street: a calmer marimba street song (104 bpm), two generated walking songs, and an original anthem (124 bpm, D major, 32 bars: verse, riser pre-chorus, big chorus; bells, marimba, plucked chords, soft kick and claps; made for the owner's daughter, who loves that kind of pop anthem, without copying any song) that always plays first when the street music starts. Bakery: the music-box and pizzicato song (112 bpm) plus two generated. Pond: the floaty bell-and-bubble song (88 bpm) plus two generated. House: the tiptoe pizzicato-and-bell song (104 bpm) plus two generated. Paint: the dreamy glockenspiel song (84 bpm) plus two generated. Night: the music-box lullaby plus two generated pad lullabies, shared by all places. `setPlace` picks the day song, `setMood` switches day/night; both crossfade at a bar boundary, and before `init()` the choice is remembered. The generated songs come from a small seeded melody maker (`genSong`, `genLull`, fixed seeds, so the same seed gives the same song). Test hooks: `_songs` (key to an array of songs), `_song()`, `_songIndex()`, `_want()`, `_songCount(place)`, `_forceEnd()`.
- Voice: `say('via'|'bravissima'|'laviamo'|'puliti'|'andiamo'|'chebuona'|'grazie'|'preso'|'trovato'|'cucu'|'dipingiamo'|'chebello')` uses Web Speech with `it-IT`.
  - Recorded mp3s are opt-in: drop `assets/sounds/<key>.mp3` and add the key to `RECORDED` in audio.js.
  - Unlisted keys are never requested, so missing files cause no 404s.
- `Sound.init()` (via `Core.snd('init')`) runs on **both** pointerdown and pointerup. Mobile browsers unlock audio on pointerup.

### core.js and scenes
- **Scenes** register with `Core.register(name, scene)`. A scene is `{home, clock, music, enter(args), exit(), update(dt), render(g), pointer(type, p), resize()}`; see the header of `js/core.js`.
  - `Core.go(name, args)` fades out (0.4 s, to the cream wall color), calls `exit()` then `enter(args)`, and fades in. `args` always exists and `args.from` is the previous scene's name (`null` at start). Taps are ignored during the fade, and a second `go` is dropped. `Core.after(sec, fn)` timers are cleared on every scene change.
  - `resize()` runs on the current scene after a resize (150 ms debounce), and before `enter()` when the size changed while the scene was away.
  - `music` (`'street'|'stars'|'bakery'|'pond'|'house'|'paint'|null`): on every scene switch the core calls `Core.snd('setPlace', music)` when it is set.
  - `pointer(type, p)`: the core captures pointers and sends `'down' | 'move' | 'up'` with `p = {id, x, y, dx, dy}`. Cancel, blur, hiding the page and scene changes send `'up'` for every finger, so nothing stays "held".
- **Buttons:** `#home` shows when the scene's `home` is set (`body.has-home`) and goes there: one level back, `stars`, `bakery`, `pond`, `house` and `paint` → `street` → `title`. Leaving full screen still goes to `title`. `body.playing` (hides `#title`) is set in every scene but `title`.
  - `#fullscreen` (`aria-label="Schermo intero"`, an "expand corners" icon, the size of `#home`) shows on every scene while the Fullscreen API is there (`document.fullscreenEnabled`, else `webkitFullscreenEnabled`) and the page is not in full screen (`body.can-fullscreen`, updated on `fullscreenchange`). A click calls `Core.goFullscreen()` and keeps the scene. It sits under `#mute` on the start page (clear of the name) and left of `#home` elsewhere; on a narrow portrait phone it can cover the end of a scene's star row (only seen when full screen was refused). Hidden on iPhone Safari (no API).
- **Day/night:** in `js/backdrop.js`, `CYC = { day: 75, sun: 12, night: 50, rise: 12 }` seconds. The cycle advances only in scenes with `clock: true` (the street, the pond and the star game). Skies and tinted hills are cached and crossfaded. Mood changes call `setMood`.
- **Storage:** `Core.load(key, fallbackKeys)` / `Core.store(key, value)`, always in try/catch with an in-memory copy. Best score in `bella.best`, saved on every point. The star total from every game in `bella.stars` (`Core.stars()`, `Core.addStars(n)`; the star game adds every point), which fills the jar; when missing it is seeded once from `bella.best`. Her colors in `bella.paintings` (JSON `{"<pic>": {"<regionId>": "<colorId>"}}`, only painted regions; read in try/catch, unknown pictures, regions and colors dropped, anything else counts as unpainted). The last 6 served cakes in `bella.cakes` (JSON `[{s, c, t: [[kind, x, y], ...]}]`, at most 40 toppings each, x and y in cake space 0..1; read in try/catch, corrupt data counts as `[]`). Mute state in `bella.muted` (written by audio.js). Both also read the old `stella.*` keys as a fallback: the unicorn was first misnamed Stella.
- **Start page** (`title`): HTML name, hero, play button and best-score medals.
  - Only the play button starts the game: `Core.goFullscreen()`, then `Core.go('street', {hero})`.
  - The play finger never counts as "hold" in the next scene: only fingers that go down in a scene reach it.
  - `#home` goes to the scene's `home`; leaving full screen goes to `title`.
  - iPhone Safari has no page full screen. There, "Add to Home Screen" (manifest `display: fullscreen`) is how to get it.
- **Street** (`street`): a side view `worldW = max(4.8 W, 6.6 M)` wide, ground line `groundY = H - max(0.14 H, 0.16 M)`. Places at fractions of `worldW`: `square` 0.10, `gate` 0.26, `house` 0.42, `wall` 0.58, `bakery` 0.74, `pond` 0.90 (the same spacing in px as with the old 5 places); Bella starts at 0.18 and stays within 0.04..0.96. The decorations keep their px distance to their neighboring place: Pagi at 0.46 and the clothesline at 0.495 (as before by the house); the wall (0.56 U wide, `Town.sprite('wall')`) stands just right of the clothesline's right post.
  - Hold the left or right half: Bella trots that way at `min(max(0.35 W, 0.5 M), 1.2 * her height)` px/s (`clipClop` every half stride). A tap inside a place's tap target cancels the hold walk and walks her there; a new hold cancels that walk.
  - A finger down on a far backdrop cloud in the upper half, above the street (`Backdrop.cloudsOnScreen(camX * 0.25)`), squishes it (`Backdrop.squish(i)`, `boing`). A place under the finger wins, and the finger still counts as a hold, so walking is unchanged.
  - **Jump:** a quick tap (`down` to `up` within 0.25 s, moving less than `0.03 M`; `TAP` in `js/scenes/street.js`) that is not on a place's tap target nor on a cloud makes Bella jump: an arc `0.55 *` her height high (half with reduced motion) over 0.6 s (`JUMP`), `pose.run = 1` in the air (the gallop's leap, the walk blended out), `boing` on the way up, a 0.2 s squash around the hooves and a `clipClop` on landing; no `clipClop` strides in the air. No new jump in the air. The tap's finger still walks while it is down, so a jump tap moves her a few px. A second finger's quick tap jumps while the first holds: a finger younger than 0.25 s steers only when no older finger holds, so the jump tap doesn't turn her around.
  - **Life** (nothing to tap, no sounds): the fox's balloons sway, the clothesline flaps, the mouse drifts over in its balloon, butterflies float, and Pagi sits at `f` 0.548 (between the house and the clothesline, front layer) with the bee. Pagi is `Town.sprite('pagi')`, not a `Friends` one: the street never calls `Friends.build`. He sways like the fox at half the angle. The bee (`Town.lifeSprite('bee')`) flies a figure-eight in front of his head (`BEE` in `js/scenes/street.js`, one loop every 2 s), facing the way it flies; with reduced motion the loop is half the size and speed. Like the butterflies, the bee fades out at night. On portrait phones Pagi's head lies inside the house's tap target, so a tap on him walks Bella to the house.
  - `gate`: "Andiamo!" and `Core.go('stars', {hero})`; from `stars` she lands back by the gate. `bakery`: `door` and `Core.go('bakery')`; from `bakery` she lands back at its door. `pond`: `bubble` and `Core.go('pond', {hero})`; from `pond` she lands back by the pond. `house` (sign `hide`, on the left: Pagi sits on the right): a wiggle, `door` and `Core.go('house')`; from `house` she lands back at its door. `wall` (sign `brush`): `sparkle`, "Dipingiamo!" and `Core.go('paint')`; from `paint` she lands back at the wall. `square`: the jar jiggles and the total rises over it as stars (as the start page's medal row). No place is closed any more.
  - **The star jar** (`js/physics.js`, Matter.js): a `Phys.jar` world in jar space (a unit box, y down; walls with a rounded bottom at y 0.955, straight sides at x 0.085 / 0.915 up to y 0.18, the shoulders, the neck x 0.31..0.69 and the cork at y 0). Built settled on the street's first `enter` from `Core.stars()`: `min(floor(total / 10), 50)` big stars and `total % 10` small ones, so at most 59 bodies; past 500 it just looks full. Then it is kept: on each `enter` the total is compared with the last one the street showed (memory only, never stored) and the new stars `drop()` in from the neck, at most 3 every 0.2 s. When the small stars reach 20, or one more body would pass 60, the 10 lowest small ones merge into one big star where they lay (`snd('star', 9)` and a sparkle; past 50 big they just melt in). Never more than 60 bodies. More than 60 new stars at once: the jar is rebuilt settled from the total minus 60 and those 60 drop (4 s of drops).
    - Coming from `stars`, `bakery`, `pond`, `house` or `paint` with new stars, a big copy of the jar pops up in the middle (`popBox()`: screen center x, its middle at `0.38 H` or higher so it clears Bella and Bongo, height `min(0.42 H, 0.6 W, 1.1 u)`; scale 0 → 1 with a small overshoot, `snd('jarPop')`). It stays while the stars drop and settle (1.2 s after the last drop, at least 3 s, at most 5 s), then shrinks and slides toward the town square, into the square's jar when that is on screen. It shares the square's world, so its stars scale with it. A dropped star's first contact plays `snd('clink')` (at most every 0.05 s).
    - The world steps (1/60 s substeps, at most 3 per frame, about 0.05 to 0.2 ms) only while the square's jar is within the screen ±`L.u` or the pop-up shows, and the page is visible. `Town.drawJar(..., bodies)` draws it; the total is never shown as a number.
  - Bella is drawn `min(0.34 H, 0.55 W)` tall, from the star game's flying scale (`ppu`), so `Characters` keeps its 2 scales. Pose `walk` (0..1) and `stride` (walk phase, grows with the distance) are set here; `run` stays 0.
  - The town's size unit is `U = min(M, 0.8 H, 2 * Bella's height, (groundY - 0.18 H) / 1.36)` (the houses stay about twice Bella's height, and the tallest piece, 1.36 U, stays clear of the top-right buttons); `Town.build(U, DPR)` runs in `resize()`. Parallax: backdrop `camX * 0.25`, the mouse balloon 0.5, the street 1, front flowers 1.25.
- **Bakery** (`bakery`): `home: 'street'`, `clock: false`, `music: 'bakery'`. Modes `arrive` (the friend walks in, 2 s, sits, the wish bubble shows one random topping) → `pick` (3 shape buttons) → `oven` (`ding`, the cake slides out, 1.6 s) → `decorate` → `serve` (the give button or a tap on the friend rings the bell; Bongo carries the cake, 1.5 s) → `eat` (2.5 s, then 1 s happy) → `leave` (1.5 s) → `arrive` with the next friend in `Friends.KINDS` order (`off` while away).
  - **Decorate:** buttons for 4 creams, 6 toppings and the big give button `serve` (a cream disk: the cake, three dots, the friend's head; radius >= `0.08 M` and bigger than a tool, on the counter's edge by the friend, clear of the cake; the tools sit below it); the tool starts on `cream:pink`. Cream is stamped into the cake's own canvas on pointer events (never per frame), clipped by `cakeBase(shape).clip`. A topping tap on the cake adds it in cake space; off the cake nothing happens; past 80 toppings a tap only sparkles. A pointer `down` on the friend (`friendRect()`, not on the cake) serves like the give button; only `down` does. The cake needs no decoration: every cake is loved. The give button pulses and the friend hops softly from the first decoration (still with reduced motion). After 4 s idle (10 s with nothing on the cake) `Art.drawTapHint` alternates every 1.5 s between the friend and the give button; any `down` hides it. The bell sprite on the counter is only a picture.
  - **Stars:** 3 per served cake, +2 (confetti, `fanfare`, "Bravissima!") when the wish topping is on it, through `Core.addStars`, exactly once per cake (a guard flag in `reward()`). They fly to the visit's star row at the top left. Then the cake is saved to `bella.cakes`.
  - **Leaving mid-cake** (home) gives nothing and takes nothing; coming back starts a fresh visit by the same friend.
  - **Layout:** `u = min(M, 0.9 H)`, counter top `0.62 H`, oven / Bongo / cake / friend left to right (they overlap a little in portrait), buttons in one or two rows below the counter top, each at least `0.12 M` across. The values are in the header of `js/scenes/bakery.js`.
  - Bongo is drawn alone with `Characters.drawBongo(g, pose, ppu)` at the flying-scale ppu, 0.34 u tall (so slightly soft: a sharper Bongo would need a third `Characters` scale).
- **Pond** (`pond`): `home: 'street'`, `clock: true`, `music: 'pond'`. Modes `toFly` (0.9 s from the street's spot) → `fly` (`off` while away). The values are in the header of `js/scenes/pond.js`.
  - **Bella** at `flyX` (as the star game), with the star game's hold/float values copied (not shared code), drawn `min(0.3 H, 0.48 W)` tall at the flying ppu. Her center stays between `L.top` (below the nursery, and low enough that her horn is at most 0.75 of the highest octopus arc above the water, so holding still catches) and `L.bottom = waterY - 0.42 heroH`.
  - **World:** waterline `0.78 H`, scrolling left at `max(0.2 W, 0.15 H)` px/s; lily pads, reeds and rocks pass (the lizard, `Friends.draw('lizard', 'sit')`, sits on half the rocks). The scene calls `Friends.build(0.34 u)` (as the bakery) and `Friends.buildOctopus(0.14 u)` in `enter()` and `resize()`.
  - **Bubbles:** from the horn tip (`HORN_TIP` in rig units: it is not in `Characters.anchors`) only on tap: one per pointer down (any finger) at least 0.25 s apart, never automatic, and holding only flies (the star game's hold/float stays). After 4 s without a shot while an octopus swims, `Art.drawTapHint` shows near Bella (`st.hint`, `st.idle`) until a pointer down; 0.45 W px/s with drag 0.7/s, rising slowly; they pop (`pop` at most every 0.1 s) after 3.5 s, at the nursery's bottom or at the right edge. At most 24.
  - **Octopuses:** one about every 2.2 s while fewer than 6 (caught ones count until they reach the nursery); they swim in from the right edge to a spot right of Bella but never past the bubbles' reach (the horn plus 0.85 of how far a bubble drifts in its life), and stay, bob, and pop up in arcs every 2–4 s (up to `0.45 H`, never above the nursery); the arc timer runs while they swim in, so the first arc comes 1–2.5 s after they appear. A bubble touching one: it wraps it, `flip` 0 → 1 in 0.5 s (`flip`, `giggle`, "Preso!" at most every 3 s), a red/pink burst, `Core.addStars(1)` and `st.caught + 1` at once (a `paid` flag: once per octopus), then it floats up to the nursery (1.6 s) and its star flies to the star row. Blue for 20 s: it flips by itself (+1 star). Every 10 caught: confetti, `fanfare`, "Bravissima!", the nursery rains stars for 2 s (`st.party`).
  - **Leaving** (home) keeps the stars already given; coming back starts a fresh visit (`caught` 0).
- **Friends cache rule:** `Friends` keeps one friend size and one octopus size. Every scene that draws friends (bakery 0.34 u, pond 0.34 u and octopus 0.14 u, house 0.22 u for both) calls `Friends.build` / `Friends.buildOctopus` in `enter()` with its own size, and from `resize()`; at the cached size they do nothing. A new scene with friends must do the same.
- **House** (`house`): `home: 'street'`, `clock: false`, `music: 'house'`. Modes `hide` (the friends run to random distinct spots, `T.hide` 0.7 s, `scurry`) → `seek` → `party` (all 5 found) → `hide` (`off` while away). The values are in the header of `js/scenes/house.js`.
  - **Peeking:** in `seek`, every 0.8–1.5 s when nobody peeks or runs, one unfound hidden friend peeks (raised `0.35 hide.h`; `rustle`, a small wiggle, "Cucù!" at most every 6 s). At `peekT >= st.wait` it scurries in plain sight to a free spot (`scurry`, `giggle`, `T.scurry` 0.6 s), and `st.inRow = 0`. Never a fail sound, nothing taken.
  - **Tap a spot:** it wiggles (`rustle`). A friend hiding there, peeking or not, is found; also in the first 0.25 s of its scurry, from the spot it left (it is then found, not run away: never both). Found: `giggle`, "Trovato!" (at most every 3 s), `Core.addStars(1)`, the star flies to the star row, the friend pops out and stands in a line next to Bella, waving, Bella is happy. `inRow++`, `wait = max(2.5, 5 - 0.5 inRow)`.
  - **Party:** all 5 found: they cheer, confetti, `fanfare`, "Bravissima!", +2 stars; after 3 s a new round (`round + 1`, `wait = 5`, `inRow = 0`), the friends run from Bella to new spots.
  - **Furniture order:** the 8 pieces go to the 8 slots in a random order (`order` in `js/scenes/house.js`), shuffled on every `enter()` and at every new round, never the same order twice in a row. At a new round the pieces move while the friends run back to hide, with a soft poof of sparkles on each. Spot ids (`SPOTS` index, kind) never change, only their slot. The back row is drawn first.
  - **Layout:** `u = min(M, 0.9 H)`. One row of 8 slots at `0.64 H` when `W / H > 1.5`, else two rows of 4 at `0.46 H` and `0.7 H`, each piece scaled to fit its slot; tap targets centered on the hiding friend (kept on screen), radius at least `0.075 M`. Bella `min(0.3 u, 0.28 H)` tall by the door at the bottom left, at the flying-scale ppu; found friends in a line to her right. `House.spot(kind)`: back, the friend (only when it peeks: a hidden friend isn't drawn), front.
  - **Leaving** (home) keeps the stars already given; coming back starts a fresh round.
- **Painted wall** (`paint`): `home: 'street'`, `clock: false`, `music: 'paint'`. Modes `pick` (the six frames) → `open` (0.4 s zoom; instant with reduced motion) → `paint` ⇄ `done` (3 s) → `back` to `pick` (`off` while away; `enter()` always starts in `pick`). The values are in the header of `js/scenes/paint.js`.
  - **Pictures:** regions are `Path2D` in picture space; a tap is tested with `isPointInPath` (`Mural.hit`). No `getImageData`, no flood fill. A `down` inside the picture's box plus 60 picture units paints `hit(..., true)` (rings of 30/60/90 find the nearest part); a `move` of the same finger paints `hit(..., false)` only when the part differs from the last one of that stroke. Only the first finger paints.
  - **Fill:** two fill canvases (before and after); `Mural.paint` recomposes only when a color changes (`st.composes`), the new fill spreads from the finger in a circle clip (0.35 s). Per frame only blits, transforms and that one clip.
  - **Pots:** 9 colors, `rainbow` (the next of `Mural.RAINBOW` per part painted), `sponge` (deletes the color), `back`; tool starts on `color:mushroom`. The `clean` bucket works only after a 1 s hold (a ring fills); then every part fades back (0.6 s, `wipe`), `colors = {}` is saved; stars stay.
  - **Stars:** 3 per finished picture (`Core.addStars(3)`), once per opening (`paid` cleared when opened from the frames). The change that leaves every part colored finishes it, so a full picture opened again pays on its first change. Nothing per part.
  - **Saved** on pointer `up` after a change, on `back`, after a clean and in `exit()`.
  - **Layout:** `u = min(M, 0.9 H)`. Portrait: `S = min(0.92 W, 0.5 H)` at `max(0.12 H, 86)`, two rows of 6 buttons below (each `max(0.12 M, min(W / 6.4, 0.16 M))`), the bucket bottom right and Bella bottom left (beside the picture on squarish screens). Landscape (`W / H > 1.2`): `S = min(0.8 H, 0.42 W)` centered at `0.4 W`, the 12 buttons in a 4 x 3 grid to the right below `#home`/`#mute`, the bucket and Bella in the left strip. Frames: 2 x 3 (portrait) or 3 x 2 (landscape), each at least `0.26 M`.
  - Bella at the flying-scale ppu (`Characters` keeps 2 scales); her horn glows on each change. No `Friends` here.
- **Star game** (`stars`): modes `toFly` → `fly` → `toWash` → `wash` → `clean` → `toFly` (`off` while away).
  - **Squishy clouds:** when Bella's body circle touches a cloud (cooldown 0.6 s per cloud), its `Phys.spring()` is kicked and it draws `scale(1 + s, 1 - s)` around its center, `s` clamped to ±0.25. Bella hops: `vy = min(vy, 0) - 0.9 M`, capped to `sqrt(2 * 0.85 H * (y - top))` so the float's apex stays at or below `heroLimits().top`; holding still works (no control lock). `boing`, `st.hops++`.
  - **Bubbles bump:** the wash bubbles and the pond bubbles call `Phys.separate(bubbles, 2)` every frame after moving (in the pond the push also moves the wobble's base line). Bubbles never push an octopus or Bella.
  - **Mud:** when `st.sinceWash >= 15` a mud cloud spawns. Hitting it splashes splotches at the anchors. The rig is drawn to an offscreen canvas and the mud is drawn on it with `source-atop`. Rubbing cleans it; then +5 bonus stars.
  - **Milestones:** 10, 25, 50, then every 50 (`milestoneIn`). Each one gives confetti, a rainbow, `fanfare` and the voice "Bravissima!".
  - **Score bar:** a row of stars; every 10 stars fills one big star. No numbers.
- `DPR` is capped at 2.

## Conventions

- **Commits:** conventional commits (`feat:`, `fix:`, `docs:`, `chore:`). Small steps. End every message with the trailer `Assisted-by: Claude Code:<model>`, for example `Assisted-by: Claude Code:claude-opus-5-5`. Never add `Co-Authored-By` or `Signed-off-by`.
- **Commit or push only when the owner asks.** Standing exception (owner, 2026-12-06): once a change is done and its tests pass, push `town` and publish the `/next/` preview (and push `main` with only `next/` changed) without asking. Replacing the live game still needs an explicit go from the owner.
- `.serena/` stays untracked on purpose, and `.venv/` is gitignored.
- **Agents:** at most 3 roles:
  - a UI/graphic designer (character art goes to a Fable-model subagent),
  - an implementer,
  - a sound designer.

  Give each one a file it owns, and tell it which files it must not touch.
- **Docs:** keep `README.md` in sync when you change how to play, the files, or the tools. Check every name you write against the code: an earlier README cited functions that did not exist.

## Deploying (GitHub Pages)

- Pages serves `main` at `/`. It was enabled with `gh api -X POST repos/gsanchietti/unicorn/pages -f "source[branch]=main" -f "source[path]=/"`.
- **Bump `VERSION` in `sw.js`** (a number, for example `12` → `13`) whenever any cached file changes. One `sw.js` serves both the live game and the `next/` preview: it reads its scope and uses the cache `bella-v<VERSION>` at the root and `bella-next-<VERSION>` in `next/`, deletes only its own old caches, matches only in its own cache, and the root worker ignores `/next/` requests. Add new game files to `FILES` in `sw.js`, or they won't work offline. Phones pick up the new version on the next launch.
- **Cache-bust after a deploy when checking the live site.** In the page, `fetch()` each changed file with `{ cache: 'reload' }`, then `location.reload()`.
  - A `?v=N` query alone is not enough. Once the service worker is installed, it matches with `ignoreSearch: true`. Bump `VERSION` too, or unregister the worker in DevTools.

## Release and preview flow

Since 2026-12-06 the live game at https://gsanchietti.github.io/unicorn/ IS the fairy town (`main` root = the game from `town`). Work still happens on `town`; `main` gets it in two ways:

1. **Preview** (`/next/`, automatic, owner's standing OK): when a change is done and its tests pass, run `tools/publish-preview.sh . .worktrees/main` (it replaces `next/` on `main` with the game files only and renames the copied manifest app to "Bella e Bongo (prova)"), commit in `.worktrees/main` and push `town` and `main`. `.worktrees/main` is a `git worktree` of `main` (create it once with `git worktree add .worktrees/main main`; `.worktrees/` is git-ignored). Never switch the main checkout away from `town`.
2. **Live release** (only on the owner's explicit go): in `.worktrees/main`, `git merge --no-ff town` (the root files become `town`'s), republish `next/` with the script, run the full tests, commit and push. The release on 2026-12-06 was the merge `42bbd0a`.

One `sw.js` serves both: it reads `self.registration.scope` and uses the cache `bella-v<VERSION>` at the root and `bella-next-<VERSION>` in `next/`. Each worker deletes only its own old caches and matches only in its own cache, and the root worker ignores `/next/` requests. Bump `VERSION` (a number) whenever a cached file changes. The live game and the preview share one origin, so they share `localStorage` (`bella.best`, `bella.stars`, `bella.cakes`, `bella.paintings`, `bella.muted`). The test `live game and preview stay separate` builds this site in a temp folder and checks the upgrade from the old `bella-v4` cache.

## Asset tools

- **Icons.** Open `tools/icons.html?size=N&pad=P&crop=head` and screenshot `#icon`. `pad=0.12` is for the maskable icon; `crop=head` (Bella's head on a round badge) is for the 16/32 px favicons. The page sets `document.title = 'ready'` when it is drawn.
  - To render them, use a short puppeteer script: for each icon, set the viewport to size x size at DPR 1, `goto` the file:// URL, `waitForFunction(() => document.title === 'ready')`, then `(await page.$('#icon')).screenshot({ omitBackground: true })`.
  - Sizes: 16 and 32 with crop=head, 180 (`apple-touch-icon.png`), 192, 512, and 512 with pad 0.12 (`icon-maskable-512.png`).
- **Title font.** `assets/fonts/title.woff2` is a subset of Comfortaa Bold containing only the glyphs of "Bella e Bongo".
  - If you change the title text, re-subset it: `pyftsubset Comfortaa-Bold.otf --text="..." --flavor=woff2` (fonttools + brotli; Fedora path `/usr/share/fonts/aajohan-comfortaa-fonts/`).
  - Then rename the name-table entries `Comfortaa` → `Bella Title`, and the CFF font names to `BellaTitle`. OFL forbids keeping the Reserved Font Name on a modified font.
  - Keep `OFL.txt` next to it.
- **Photo cut-outs.** Use `tools/cutout.py` (rembg, default model `birefnet-general`) in a local venv: `python3 -m venv .venv && .venv/bin/pip install "rembg[cpu]" pillow numpy`. See the README for `--turn`. The first run downloads a large model.

## Gotchas learned the hard way

- `isnet-general-use` cut off Bongo's feet. Use `birefnet-general`.
- Filtering the photos into "drawings" with OpenCV looked smudgy and lost detail, so the owner rejected it. The characters are drawn in code instead. Don't retry the filter route.
- Listing voice mp3s that don't exist made a 404 and a console error on every load. That is why `RECORDED` is opt-in.
- Pages had a `favicon.ico` 404 until a real icon was linked.
- Chrome kept serving old JS after a deploy (see Deploying).
- One release was pushed without `index.html` and `style.css`. Run `git status` before you push.
- Closing a puppeteer browser context while the service worker is still installing made the NEXT `createBrowserContext` fail ("Session with given id not found"). It showed up once `sw.js` cached two more files. `open()` in `tests/render.test.js` now waits for `navigator.serviceWorker.ready` (at most 3 s) before closing.
- Web Audio offline renders never finish under headless Chrome's virtual time (`--dump-dom`). Drive audio tests over the DevTools protocol on a real-time page instead.

## Known issues

- Bongo's face blurs briefly during the head turn.
- From the side, the overall strap reads like a bag strap.
- Bella is pinker than the mauve toy.
- At the mint step of its color cycle, the horn turns greenish.
- The knees are round "ball" bumps, a little doll-like. When fully tucked, the front hooves continue the cannon line instead of dangling.
- No test on a real device yet. The `visibilitychange` pause and multi-touch are exercised only with synthetic events in headless Chrome.
- Waiting for the owner's review of the preview: the octopus's grumpy blue face (too cross?); a strip of empty sky above Bella in the portrait pond (it comes from the horn-meets-arcs rule); the lizard sits upright and looks a little frog-like; Bongo is slightly soft in the bakery; the stars have 5 points while the mural's have 6; no sound or voice has been heard by a person yet.
