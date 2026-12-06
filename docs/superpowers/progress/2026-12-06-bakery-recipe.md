# SDD ledger — plan: docs/superpowers/plans/2026-12-06-bakery-recipe.md

Owner go: 2026-12-06 ("go with bakery 2"). Spec: docs/superpowers/specs/2026-11-22-fairy-town-design.md ("The bakery").
Start BASE: e2eaa2f

## Pre-flight scan
| Tasks | Shared file / interface | Finding |
|---|---|---|
| 1 ↔ 2 | js/art-bakery.js new API (ingredient, recipeCard, bowl, spoon, pan, ovenCake, tier, tiers icons) | T1 writes placeholders, T2 paints behind same API. Sequential. OK |
| 1 ↔ 2 | tests/render.test.js | T1 adds bakery-* shots (placeholders), T2 adds bakery-kitchen-sheet. Sequential. OK |
| 1 ↔ 3 | Core.snd names pour/crack/stir/thump | T1 calls via Core.snd (no-op until T3); T3 owns audio.js only. Disjoint files. OK |
| 4 ↔ all | sw.js VERSION/FILES | T1 adds FILES entry, T4 bumps VERSION. OK |
| T1 self | recipe card "5 slots" vs recipeCard(done) 0..6 | consistent if each egg in the egg slot gets its own star |
| T2 self | OK |
| T3 self | OK |
| T4 self | "ask the owner before pushing" vs standing OK (2026-12-06) to publish /next/ |

Ruling: T4 publishes /next/ without asking — owner's standing OK is later than the plan — cost if wrong: a preview push the owner can revert.
Ruling: T3 runs in parallel with T1 in an isolated worktree, cherry-picked after — files are disjoint and the plan says so — cost if wrong: a cherry-pick conflict in audio tests.
Ruling: recipe card: 5 slots, egg slot holds 2 eggs, each ingredient step (6) stars its own icon — matches recipeCard(0..6) — cost: small art redo.
Ruling: T1 adds the 5 render shots now with placeholder art — T2 then only repaints — cost: none.

## Tasks
Side job (owner, mid-run): Christmas in December — art+house+street by Fable in .worktrees/christmas (branch christmas from e2eaa2f); music place 'xmas' queued for the Task 3 sound agent after Task 3. Brief: xmas-brief.md
Task 3: implementer done 5d97f7c (worktree bakery-sounds); review dispatched. Xmas music sent to same sound agent.
Task 3: complete (commits e2eaa2f..5d97f7c, review clean; minors noted: timeout-skip in test, first/last-sample click check). Awaiting cherry-pick onto town after Task 1.
Xmas music: done c43248e on bakery-sounds (Jingle Bells chorus, Deck the Halls, 1 original; night = shared lullabies). Controller spot-check of melodies OK.
Xmas art: done e088f95 on christmas (DONE_WITH_CONCERNS: tablet friends cover fire late in round — accepted; house enter() calls setPlace('house') then 'xmas' — drop the 'house' call after merging audio; helpers openGame defaults month 5). Controller looked at review JPEGs: good.
Task 1: review Approved, 0 Critical/Important, 10 Minor. Ruling: send minors 3,4,5 (stale pick check, Kitchen.reset card, held finger in stir) back to implementer — cheap and 5 matters for a child who keeps holding; minors 1,2 (card over window, Bongo not carrying) go to Task 2 designer brief; 6-10 parked.
Task 1: complete (commits e2eaa2f..b771f31, review clean after 1 fix round; minors 6-10 parked)
Integration: cherry-picked Task 3 + xmas music (f4a741a, bf51726) and xmas art (225d6bd) onto town; resolved AGENTS/README conflicts; removed the house's temporary setPlace('house')+('xmas') call (the core's getter call suffices now). Full tests running.
Task 2: dispatched to Fable in .worktrees/bakery-art (branch bakery-art from 225d6bd), allowed to move the card in Kitchen.layout. Full tests on town 225d6bd running (b0yi781y3).
Owner (14:2x): publish straight to the main URL from now on; drop /next/. Plan at Task 4: merge town→main, VERSION 13, replace next/ with a redirect + self-unregistering worker.
Full tests on town 225d6bd: audio 21/21, render 34/34, game 196/196.
Drop-next: dispatched sonnet implementer on town (brief drop-next-brief.md). Task 2 review dispatched. Tablet bakery 16 ms/frame (pre-existing per Fable) — to measure when machine idle.
Task 2: review Approved with 2 Important (card layout copies scene numbers; oven window radius duplicated) + minor star overlap → fix round 1 sent to Fable.
Drop-next: done 8161606 (VERSION 13, retired-next/, test replaced; full game 196/196). Controller read sw.js + retired-next: OK. AGENTS known-issues 'preview' wording: fix at publish.
Task 2: complete (commits 225d6bd..76b9e3e on bakery-art → d55c2f4, 04e6043 on town; review clean after 1 fix round). helpers ctx.close waits for SW (fixes flaky 'Session with given id not found'). Bakery tests 35/35. Full suite next.
Task 4 (publish): full suite on 759d670: audio 21/21, render 35/35, game 196/196. Released straight to live (owner's new standing OK): main cfb9dc7 (merge town) + 35771af (next/ = retired redirect), bella-v13. Pages built 35771af. Live headless check: 3-tier cake baked by real taps → decorate, serve +3 stars; house in December shows the tree/fireplace and plays 'xmas'; worker scope /unicorn/, caches [bella-v13]; /next/ lands on the game; 0 errors.
Ruling: no separate whole-branch final review — every piece had its own task review (all clean after fix rounds), the merged tree passed the full suite and a live play — cost if wrong: a cross-piece bug found later by the owner.
