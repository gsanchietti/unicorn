# Bakery 2: Recipe, Oven and Tiers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the bakery into a real little recipe:
1. pick how many tiers;
2. add the ingredients by following a picture recipe card;
3. stir;
4. pour;
5. bake, then take the cake out of the oven;
6. stack the tiers;
7. decorate each tier;
8. give the cake to the friend.

**Architecture:**
- The bakery scene (`js/scenes/bakery.js`, today about 970 lines) keeps the friend's visit, decorating, serving and stars.
- The new kitchen steps (recipe card, bowl, stirring, pans, oven, stacking) go into a new helper, `js/bakery-kitchen.js` (`window.Kitchen`). It owns the kitchen state and its drawing and hit-testing; the scene calls it during the new modes. This keeps both files a size an agent can hold.
- `js/art-bakery.js` gains the kitchen sprites behind new API names, and the scene's tier cakes reuse `cakeBase`.
- `js/audio.js` gains the kitchen sounds.

**Tech Stack:** plain HTML/CSS/JS (classic scripts, Canvas 2D, Web Audio). Tests use Node 22 `node:test` with `puppeteer-core`.

**Spec:** `docs/superpowers/specs/2026-11-22-fairy-town-design.md`, "The bakery", changed by the owner on 2026-12-06 (this plan rewrites its steps 2–3; the spec is updated in Task 1).

## Owner's decisions (2026-12-06)

- **Ingredients: follow the card in order.** A picture recipe card on the wall shows the ingredients in a row. Only the next one glows on the shelf.
- **Oven: tap to take it out.** When the cake is golden a bell rings and she taps the oven. If she waits, it stays golden: it never burns.
- **Layers: stacked tiers.** She bakes 1, 2 or 3 tiers. Bongo stacks them, and each tier gets its own cream and toppings.

## Global Constraints

- Every hard rule in `AGENTS.md` holds:
  - **nothing to read:** the recipe card is pictures only;
  - **no wrong answers:** tapping a not-yet ingredient makes it wiggle and the right one glows brighter, with no fail sound and nothing lost;
  - no game over, points never subtracted;
  - one finger, every button at least `0.12 * M` across;
  - 60 fps with nothing expensive per frame (batter, cream and fill drawn into cached canvases only when they change);
  - `file://` works, no `getImageData`;
  - classic scripts, audio only through `Core.snd`, storage only through `Core.load` / `Core.store`;
  - `Characters` keeps 2 scales;
  - the Friends cache rule.
- **Kept from today:**
  - the friend's visit and wish (the wish may be on any tier);
  - the 4 creams and 6 toppings;
  - the give button and tap-the-friend serving;
  - 3 stars per cake, +2 with the wish, once per cake;
  - leaving mid-cake gives and takes nothing;
  - the window with the last 6 cakes.
- **The whole cake stays short:** about 60–90 s for a 5-year-old, from the friend sitting to serving. Every timed step has a soft idle hint (`Art.drawTapHint`) after 4 s.
- `sw.js`: add `js/bakery-kitchen.js` to `FILES`, `VERSION` up at publish. `index.html`: `js/bakery-kitchen.js` right before `js/scenes/bakery.js`.

## The new flow (`st.mode`)

`arrive` → **`tiers`** → **`recipe`** → **`stir`** → **`pour`** → **`bake`** → **`stack`** → `decorate` → `serve` → `eat` → `leave` → `arrive`.

1. **`tiers`:** three big buttons `tiers:1|2|3`, each a picture of a stack of 1, 2 or 3 round cakes. A tap sets `st.tiers`. The old shape step goes away: tiers are round, and the top tier is a heart when she picks 1 tier (so the heart stays in the game).
2. **`recipe`:**
   - The card (on the wall above the counter) shows 5 picture slots in order: `flour`, `sugar`, `egg`, `milk`, `butter`. The egg slot shows two eggs, and the egg needs 2 taps.
   - The shelf below the counter shows the same 5 ingredients as big buttons. Only `Kitchen.next()` glows and gently bobs.
   - **Tap the glowing one:** it flies to the bowl and pours or drops in, with its own sound (`pour`, `crack` for the eggs, `plop` for butter). The batter in the bowl grows a step, the card's slot gets a star, and the next one glows.
   - **Tap another one:** it wiggles, and the right one pulses bigger (no sound but a soft `rustle`).
   - After 4 s idle, the tap hint shows over the glowing one.
   - When all are in, go to `stir`.
3. **`stir`:**
   - A wooden spoon appears in the bowl. She circles her finger in the bowl: the spoon follows, the batter swirls, and a ring around the bowl fills with the angle swept (about 2.5 full turns, which a few quick circles do).
   - `snd('stir')` loops softly while the finger moves, at most every 0.3 s.
   - A tap and hold without circling also slowly fills the ring (so a child who just presses gets there too).
   - When full, go to `pour`.
4. **`pour`:**
   - `st.tiers` pans sit on the counter (big, middle, small).
   - A tap on the bowl tips it, the batter pours into each pan in turn (0.6 s each, `pour`), then it's on to `bake`.
5. **`bake`:**
   - Bongo carries the pans into the oven (1 s). Through the oven window the batter rises and turns golden (3.5 s, with a happy oven wiggle).
   - Then `snd('ding')` and the oven glows and bobs; the golden cake waits.
   - **Tap the oven:** Bongo takes the tiers out, then it's on to `stack`.
   - After 4 s idle, the tap hint shows over the oven. It never burns.
6. **`stack`:**
   - Bongo stacks the tiers on the plate, biggest first, each with a little bounce and `snd('thump')`, about 0.5 s per tier.
   - Then on to `decorate`, with the stacked cake centered.
7. **`decorate`** (multi-tier):
   - Each tier has its own cream canvas, clipped by its `cakeBase` shape.
   - **Cream:** strokes stamp into the tier under the finger. The tier is chosen on pointer `down`, and the stroke stays on that tier while the finger moves.
   - **Toppings:** they land on the tier tapped, in that tier's space 0..1.
   - The 80-topping cap is for the whole cake.
   - The give button and tap-the-friend work as today.
8. **Serving and the rest:** unchanged. Bongo carries the whole stack.

## Data

`bella.cakes` becomes `[{n, s, tiers: [{c, t: [[kind, x, y], ...]}, ...]}]`:
- `n` is the number of tiers, 1–3;
- `s` is the top tier's shape;
- each tier keeps at most 40 toppings.

The old format `{s, c, t}` is still read, as a 1-tier cake. Corrupt data still counts as `[]`, and at most 6 cakes are kept. The window thumbnails draw the stack.

## Review Focus

1. **Tapping wrong ingredients many times, or tapping during the fly-to-bowl animation:** each ingredient goes in exactly once, in order, and the egg takes 2. Test: `wrong and rapid ingredient taps keep the recipe in order`.
2. **A child who never circles in `stir`:** holding still fills the ring within about 8 s, and plain taps also count a little. Test: `holding still in stir still finishes`.
3. **Waiting at the oven forever:** the cake stays golden, the hint shows, and there is no penalty. Leaving with home and coming back starts fresh. Test: `the oven waits and never burns`.
4. **Decorating across tiers:** a stroke that starts on tier 1 and moves over tier 2 stays on tier 1, a topping tapped on the boundary goes to the tier under the finger, and the cap of 80 is for the whole cake. Test: `a cream stroke stays on its tier`.
5. **Old saved cakes and corrupt data:** old `{s, c, t}` cakes show as 1-tier in the window, and junk is ignored. Test: `old and corrupt saved cakes`.

---

### Task 1: Kitchen flow and multi-tier decorating (implementer)

**Files:**
- Create: `js/bakery-kitchen.js` (`window.Kitchen`).
- Modify:
  - `js/scenes/bakery.js`;
  - `js/art-bakery.js`: **placeholder** kitchen sprites behind the new API, which Task 2 paints;
  - `index.html`, `sw.js` (`FILES`);
  - `docs/superpowers/specs/2026-11-22-fairy-town-design.md` ("The bakery" steps 2–3 per this plan);
  - `AGENTS.md`, `README.md`.
- Test: `tests/game.test.js` and `tests/helpers.js`:
  - update `playBakery` so it can stop at `tiers`, and add `bakeCake(page, n)`, which runs the kitchen to `decorate` through the hook;
  - update the existing bakery tests from `shape:*` to `tiers:*` plus the kitchen.

**Interfaces:**
- **`window.Kitchen`:**
  - `Kitchen.RECIPE = ['flour', 'sugar', 'egg', 'egg', 'milk', 'butter']`;
  - `Kitchen.reset(tiers)`;
  - `Kitchen.next() -> kind|null`;
  - `Kitchen.add(kind) -> bool` (false if it isn't next: the wiggle case);
  - `Kitchen.stirAdd(radians)`, `Kitchen.stirDone() -> bool`;
  - `Kitchen.layout(L)`, `Kitchen.draw(g, mode, t)`;
  - `Kitchen.hit(x, y) -> 'shelf:<kind>'|'bowl'|'oven'|null`.

  The bakery scene keeps the mode machine and calls Kitchen for the kitchen modes.
- **`window.Bakery` additions** (placeholders now, painted in Task 2), all pre-rendered in `Bakery.build`:
  - `Bakery.ingredient(kind) -> {c, w, h}` (centered; `flour`, `sugar`, `egg`, `milk`, `butter`);
  - `Bakery.recipeCard(done)` -> `{c, w, h}`, the card with `done` slots starred (cache all 7 states: 0–6);
  - `Bakery.bowl(fill)` -> `{c, w, h}` for `fill` 0..6 (batter levels; cache all), plus `Bakery.spoon()`;
  - `Bakery.pan(size)` -> `{c, w, h}` for `big`, `mid`, `small`, empty and full (`Bakery.pan(size, true)`);
  - `Bakery.ovenCake(p)` -> the cake seen through the oven window, `p` 0..1 from batter to golden (cache 6 steps);
  - `Bakery.tier(size, shape)` -> `{c, w, h, clip(g)}`, like `cakeBase`, for `big`, `mid`, `small` and `round`, `heart`;
  - `Bakery.icon('tiers:1'|'tiers:2'|'tiers:3')`.
- **Hook:** `__bella.bakery.st` gains `tiers`, `recipeDone` (count), `stir` (0..1), `ovenReady` and `tier` (the tier the current stroke is on). `buttons()` shows `tiers:*` in `tiers` and `shelf:*` in `recipe`. There are new helpers: `kitchenRects()` (`{bowl, oven, shelf: {kind: rect}}`) and `tierRects()`.
- **Sounds** through `Core.snd` (no-ops until Task 3): `pour`, `crack`, `stir`, `thump`, plus the existing `plop`, `ding`, `rustle`.

- [ ] **Step 1: Write the failing tests** (both sizes unless noted):
  - `pick tiers, follow the recipe, stir, pour, bake, stack`: tap `tiers:3`, then the 6 shelf taps in order (the egg twice), then circle in the bowl until `stir` is 1, tap the bowl, wait until `ovenReady`, tap the oven, then wait for `decorate`. Expect `tierRects().length === 3`.
  - The Review Focus tests: `wrong and rapid ingredient taps keep the recipe in order`, `holding still in stir still finishes`, `the oven waits and never burns` (wait 15 s at the oven: still `bake` with `ovenReady`, no errors, no stars change), `a cream stroke stays on its tier`, `old and corrupt saved cakes`.
  - `a 3-tier cake with the wish on any tier gives 5 stars`; `a plain 1-tier cake gives 3`.
  - `the whole cake fits in about 90 s with quick taps` (portrait, through real taps with no hook shortcuts; under 90 s of game time).
  - `tests/render.test.js` (coordinate: only add shots after Task 2 lands, or add them now as placeholders): `bakery-tiers`, `bakery-recipe`, `bakery-stir`, `bakery-oven-ready`, `bakery-decorate-3tiers`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** (with placeholder art).
- [ ] **Step 4: Run** the test files with timeouts. Expected: all pass, and the bakery render is under 8 ms in every mode.
- [ ] **Step 5: Update the spec, AGENTS.md and README.md.** Commit `feat: the bakery recipe, oven and stacked tiers`.

### Task 2: The kitchen in the wall style (Fable designer)

**Files:** `js/art-bakery.js` (replace the placeholder bodies of the new API; keep everything else), `tests/render.test.js` (a kitchen sheet `bakery-kitchen-sheet`: every ingredient, the card at 0–6, the bowl at 0–6 with the spoon, the pans empty and full, the oven cake at 6 steps, the tiers in 3 sizes in round and heart, the tier icons), and review JPEGs `docs/superpowers/review/bakery2/`.

- [ ] Draw in the mural style:
  - a flour sack with a little cloud of flour;
  - a sugar jar;
  - a round egg;
  - a milk bottle;
  - a butter block on a dish;
  - a cream-colored mixing bowl with batter rising in steps;
  - a wooden spoon;
  - round cake pans;
  - a golden sponge seen through the round oven window;
  - tiers that stack neatly (the same width ratios as the pans);
  - the recipe card as a little framed paper on the wall with picture slots and stars (no letters, no numbers).
- [ ] Run `node --test render.test.js` and the bakery tests. Commit `feat: paint the kitchen: recipe card, ingredients, bowl, pans and tiers`.

### Task 3: Kitchen sounds (sound designer, isolated worktree, in parallel with Task 1)

**Files:** `js/audio.js`, `tests/audio.test.js` only.

- [ ] Add these, all soft, click-free, and inside try/catch:
  - `pour()`: a soft powdery or liquid pour, about 0.5 s;
  - `crack()`: a gentle egg crack, about 0.2 s;
  - `stir()`: a soft swish, about 0.3 s, rate-limited 3/s;
  - `thump()`: a soft cushioned stack, about 0.25 s.
- [ ] Write the tests (the functions exist and never throw, the rate limit, the click test).
- [ ] Commit `feat: add the kitchen sounds`.

### Task 4: Publish (controller)

- [ ] Bump `VERSION`, run the full tests, publish to `/next/`, ask the owner before pushing, then check the live preview by baking a cake.
