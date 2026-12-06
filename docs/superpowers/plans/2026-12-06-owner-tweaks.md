# Owner Tweaks (2026-12-06) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Four changes the owner asked for after trying the preview:
1. Bella can jump while walking on the street.
2. A sign by the house shows that hide and seek is inside.
3. In the house, the furniture is placed in a random order, and the friends hide quicker.
4. A button to go full screen.

**Architecture:**
- Small changes in the existing scenes and the core:
  - `js/scenes/street.js`: the jump and the house sign field;
  - `js/scenes/house.js`: shuffled spots and quicker timings;
  - `js/core.js`, `index.html`, `style.css`: the full-screen button.
- New art only for the sign picture (`Town.drawSign(..., 'hide', ...)` in `js/art-town.js`).

**Tech Stack:** plain HTML/CSS/JS (classic scripts, Canvas 2D). Tests use Node 22 `node:test` with `puppeteer-core`.

**Spec:** `docs/superpowers/specs/2026-11-22-fairy-town-design.md` ("The street", step 6 hide and seek), as changed by the owner on 2026-12-06 (this plan).

## Global Constraints

- Every hard rule in `AGENTS.md` holds:
  - nothing to read; one finger; big targets;
  - 60 fps with nothing expensive per frame;
  - `file://` works;
  - audio only through `Core.snd`;
  - the hard rule "one-touch control" stays true for flying (the jump is a street-only extra).
- `Characters` keeps 2 cached scales.
- `sw.js` `VERSION` goes up at publish (the controller does it).

## Decisions (controller rulings, owner can change them)

- **Jump trigger:** a quick tap (pointer `down` then `up` within 0.25 s, moving less than `0.03 M`) that is NOT on a place's tap target and NOT on a backdrop cloud makes Bella jump. Holding a half still walks, and a second finger's quick tap while walking jumps too, so she can jump while walking.
  - The jump: an arc of `0.55 * heroH` high over 0.6 s, `pose.run = 1` in the air (the gallop's stretched leap), a soft landing squash, `snd('boing')`.
  - No new jump while in the air.
  - With reduced motion, the arc is half as high.
- **House sign:** the house place gets `sign: 'hide'` (side -1, so it doesn't sit on Pagi). The picture: a friend's two ears and big eyes peeking over the edge of a curtain or box, smiling.
- **Random furniture:** the 8 spots go to the layout slots in a random order, shuffled on every `enter()` and at every new round (after the party). The friends' hiding spots are random as before.
  - The swap happens while the friends run back to hide, with a soft "poof" sparkle on each piece.
  - Slots and scaling are unchanged; only which piece sits in which slot changes.
- **Quicker hiding:** `T.hide` 1.2 → 0.7 s (the run at the start of a round), and `T.scurry` 0.9 → 0.6 s (a friend running to a new spot). The peek wait (5 s → 2.5 s) is unchanged.
- **Full-screen button:** `#fullscreen`, a round button next to `#home` and `#mute`, with the same look and an "expand corners" icon (no text).
  - It shows only when the Fullscreen API is available and the page is not in full screen (it is hidden on iPhone Safari, where `display: fullscreen` from Add to Home Screen is the way).
  - A click calls `Core.goFullscreen()` and keeps the current scene.
  - Leaving full screen still goes to `title`, as today; that rule is unchanged.
  - It works on every scene, the start page included.

---

### Task 1: Jump, house shuffle and speed, full-screen button (implementer)

**Files:**
- Modify: `js/scenes/street.js` (jump, `sign: 'hide'` on the house), `js/scenes/house.js` (shuffle, timings), `js/core.js` (the button's show/hide and click), `index.html`, `style.css`, `AGENTS.md`, `README.md`
- Test: `tests/game.test.js`, `tests/helpers.js` if needed. Not `tests/render.test.js`: the designer edits it at the same time.

**Interfaces:**
- `__bella.street.st` gains `jumpT` (seconds into the jump, 0 on the ground) and `jumps` (count).
- `__bella.house.spots()` keeps its shape. `__bella.house.layout()` returns the kinds in slot order (to test the shuffle).
- `#fullscreen` is a `<button>` with `aria-label="Schermo intero"` (for parents and screen readers; no visible text).

- [ ] **Step 1: Write the failing tests:**
  - `a quick tap makes Bella jump`: on the street, tap at `(0.5 W, 0.3 H)`, away from places and clouds (or after checking that `cloudsOnScreen` is empty there). `st.jumps` grows by 1, and Bella's screen y goes up then comes back.
  - `jump while walking`: finger 1 holds the right half; finger 2 taps quickly. `st.jumps` grows by 1 and `st.x` keeps growing.
  - `a tap on a place still walks there, no jump`: tap the gate. `st.target` is set and `st.jumps` is unchanged.
  - `the house sign is there`: `places()` for `house` has a sign (through a hook field `sign`, or check the street's place list).
  - `furniture is shuffled each visit and round`: enter the house 5 times and collect `layout()`; at least 2 different orders. Then after a party (find all), the layout changes, with no errors.
  - `friends hide quicker`: from entering, mode `seek` comes within 0.7 s + fade + margin (assert the `hide` phase is at most 0.8 s using `st.mode` timing). A scurry finishes within 0.7 s.
  - `the full-screen button shows and enters full screen`:
    - on the start page and on the street, `#fullscreen` is visible when `document.fullscreenEnabled`;
    - a click calls `requestFullscreen` (stub it in the test, `evaluateOnNewDocument`, to record the call), and the scene is unchanged;
    - when `document.fullscreenElement` is set, the button is hidden.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd tests && npm test` (run each file with a timeout if a run hangs). Expected: all pass.
- [ ] **Step 5: Docs.** Update `AGENTS.md` (the street jump, the house shuffle and timings, `#fullscreen`, the hook fields) and `README.md` (how to play: jump, full screen).
- [ ] **Step 6: Commit** `feat: jump on the street, shuffled house furniture, a full-screen button`.

### Task 2: The hide-and-seek sign (Fable designer, in parallel with Task 1)

**Files:** `js/art-town.js` (`drawSign` handles `'hide'`), `tests/render.test.js` (add `'hide'` to the signs on the town sheet), `docs/superpowers/review/step2/town.jpg`

- [ ] Draw the `'hide'` sign in the same round sign style as `star`, `cake`, `octopus` and `brush`: a friend's ears and big googly eyes peeking over a curtain or box edge, smiling, nothing scary.
- [ ] Run `node --test render.test.js`, then commit `feat: a hide-and-seek sign for the house`.

### Task 3: Publish (controller)

- [ ] Bump `VERSION`, run the full tests, publish to `/next/`, push (the owner asked for previews), and check the live preview.
