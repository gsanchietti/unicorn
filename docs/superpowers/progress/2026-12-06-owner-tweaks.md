<!-- Copy of the execution ledger (.superpowers/sdd/2026-12-06-owner-tweaks/progress.md), saved in git so work can resume. -->
# SDD ledger — plan: docs/superpowers/plans/2026-12-06-owner-tweaks.md

Branch town, base 5c02300. Owner 2026-12-06: jump on the street, sign by the house, random furniture + quicker hiding, full-screen button.
Rulings: see the plan's Decisions section (jump = quick tap off places/clouds, second finger while walking; sign 'hide' side -1; shuffle per enter and per round; T.hide 0.7, T.scurry 0.6; #fullscreen shown only when the API exists and not in full screen).

## Progress
Task 1: dispatched (implementer opus)
Task 2: dispatched in parallel (Fable; art-town.js + render.test.js only)
Task 2: complete (6aa638b — 'hide' sign: Pagi-brown ears, googly eyes, smile, paws over a blue box; render 31/31).
Task 1: complete (351bc99 — game 167/167, render 31/31, audio 14/14; street 0.44 ms, house 0.39/0.57 ms)
Parked for owner: #fullscreen overlaps the last 1-2 star slots on 390 px portrait in house/bakery/pond/paint (only shown when not full screen); shuffle can put the curtain/wardrobe in the front row; a jump tap walks Bella a few px during the 0.25 s.
Task 3: started (controller)
Task 3: complete (pushed main d4ba984, town e365a46 with owner OK; Pages built; /next/ bella-next-11 with #fullscreen; / unchanged).
