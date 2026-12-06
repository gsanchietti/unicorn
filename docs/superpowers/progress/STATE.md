# Fairy town: where the work stands

Updated 2026-12-06 (Bakery 2 and Christmas live; /next/ retired).

**LIVE since 2026-12-06:** the fairy town replaced the old game at https://gsanchietti.github.io/unicorn/ (release merge `42bbd0a` on `main`, cache `bella-v12`). Since the owner's OK the same day, finished work whose tests pass goes straight to the live game; the `/next/` preview is retired (it redirects to the game).

## Done (branch `town`, live at https://gsanchietti.github.io/unicorn/)

| Step | Plan | Status |
|---|---|---|
| 1. Style switch and scenes | `plans/2026-11-22-fairy-town-step1-style-and-scenes.md` | Published; owner approved the look |
| Star game adjustments | `plans/2026-11-24-star-game-adjustments.md` | Published |
| 2. The street | `plans/2026-11-24-fairy-town-step2-street.md` | Published |
| 3. The bakery | `plans/2026-11-24-fairy-town-step3-bakery.md` | Published |
| Bakery: give the cake by tapping the friend / big give button | `plans/2026-11-25-bakery-serve.md` | Published |
| 4. The bubble pond | `plans/2026-11-25-fairy-town-step4-pond.md` | Published |
| 5. Physics extras (Matter.js jar, squishy clouds, bumping bubbles) | `plans/2026-11-25-fairy-town-step5-physics.md` | Published |
| 6. The house: hide and seek | `plans/2026-11-25-fairy-town-step6-house.md` | Published |
| Pagi and the bee on the street | (spec gap fix) | Published |
| 7. Painting the wall | `plans/2026-12-01-fairy-town-step7-painting.md` | Published |
| Owner tweaks: street jump, house sign, shuffled furniture + quicker hiding, full-screen button | `plans/2026-12-06-owner-tweaks.md` | Live |
| Pond bubbles only on tap; several random songs per place + an original street anthem | (owner requests 2026-12-06) | Live |
| Bakery 2: recipe, oven, stacked tiers (painted by Fable, kitchen sounds) | `plans/2026-12-06-bakery-recipe.md` | Live (`bella-v13`) |
| Christmas in December: tree, fireplace and carols in the house; lights, wreaths, snowman on the street | (owner request 2026-12-06) | Live (`bella-v13`) |
| `/next/` retired; publish straight to the live game | (owner request 2026-12-06) | Live |

`cd tests && npm test` passed 140 of 140 at step 5. The full suite takes over 10 minutes. The live game (`/`, `bella-v4`) is unchanged.

## Step 6, hide and seek in the house: done and published

Plan `plans/2026-11-25-fairy-town-step6-house.md`, ledger `progress/2026-11-25-fairy-town-step6-house.md`. It is published as `bella-next-8` (main `14552dc`, town `c7f77cc`). The full suite passed 163 of 163. A live preview play-through found a friend in the house with no errors (2026-12-01). The pond "holding" flake is fixed (`5b7f6bb`): octopuses stay within the bubbles' reach.

## Next

1. **The owner tries the game on a phone (Bakery 2 and Christmas are new).** Open points:
   - the bakery measures about 16 ms per frame on tablet sizes in headless Chrome (also before Bakery 2);
   - the octopus's grumpy face (too cross?);
   - the empty sky above Bella in the portrait pond (about 110 px; it comes from the horn-meets-arcs rule);
   - nothing has been heard by ear yet;
   - the lizard looks frog-like, and Bongo is slightly soft in the bakery;
   - the stars have 5 points, but the mural's stars have 6.
2. **Idea kept for later, not planned:** the pop-up book street (spec "Ideas for later", preview `tools/popup-preview.html`).
3. **Releases:** finished, tested work is merged into `main` and pushed (see AGENTS.md "Release flow").

## Execution notes

- Ledgers with every ruling are in this folder. The live ones are in `.superpowers/sdd/<plan>/progress.md`, which is git-ignored.
- The `main` worktree is at `.worktrees/main`. Publish with `sh tools/publish-preview.sh . .worktrees/main`.
- Roles are capped at 3: the implementer (opus or sonnet), the Fable designer, and the sound designer (sonnet, in an isolated worktree, cherry-picked). The controller reviews.
