# V27: Make the places and the recovery work feel real

Start from published V26. Re-run the new V26 baseline, not its superseded
defect list. Build all sufficiently proven improvements this pass. Keep the
campaign strictly solo, touch-first, and free of networked play.

- **Place and light:** Compare the original wash, archive, glass, freight, and
  at least one late outdoor sector at the same resolution and camera transform.
  Add diegetic landmarks and inhabited-looking close-up details where V26
  still looks prefabricated. Improve how light separates foreground,
  background and interaction objects, not simply brighter colors or heavier
  distortion. Keep silhouettes clear in the cold palette. Reuse texture
  memory and batches or quantify the regression.
- **Solo progression:** Give players continuity between level selection, the
  brief, in-game tasks and pause/retry. Make milestones and where to go next
  legible, including after a phone interruption. Do not change combat,
  player balance, simulation outcomes or encounter tactics for this pass.
- **Animation and sound:** Look for robotic repeats, dead transitions,
  or inconsistent joins between animation and ambience. Make visible and
  audible improvements as evidenced, without additions that teach real weapon
  operation. Preserve quiet/reduced-motion paths and audio recovery.
- **Mobile playability:** Exercise simultaneous touch, the shortest safe
  viewport, interrupted load and page/tab exit. Start cleanly, fully playable
  without optional assets. Use measured comparative draw/triangle/asset
  budgets and report that hardware FPS remains unknown when applicable.
- **Release:** Compare actual matched frames; run every regression and all
  sector startup smoke tests. Verify public Site and GitHub match. Write the
  next brief from the observed V27 state and start it immediately if possible,
  keeping deployments sequential and the last validated build playable.


## Release evidence

Compare the authored art in more than one place, not only the original
quarry approach. Use the same runs at the same viewport/preset, leave room
at the bottom of the display for touch interaction, and distinguish image
comparison from a frame-rate benchmark. Route notes and checkpoint feedback
must only read campaign state: previewing the route never advances a timer,
moves the player, or changes mission completion.

## On completion, hand off directly to V28

Start with the last verified release, not a clock or an older task list.
Compare the new field log against what the player can infer from the room:
test the first relay, a branching sector, a return after pause, and a
finished route. Find the remaining parts where obstacles or references look
like generic game blocks rather than machinery. Audit changes that really
cost frames during pan, movement and reorientation rather than a single still.
Review the new room tones against quiet gameplay and test an interruption.
Implement the full evidenced set of fixes and visible upgrades, write new
regressions for them, and recheck all sectors before releasing. If the runtime
forces a handoff, continue at the earliest available wake; never ship a
half-tested build to avoid an idle gap.

V27 review candidates for V28: test whether the title communicates the
selected sector's atmosphere before committing to Load; replace the generic
recording-overlay ID with the correct sector label; investigate interrupted
scene recovery without making saves or progress ambiguous. At close range,
compare the weight of backpacks and incidental rest gestures across the four
crew types. These are audit candidates, not assumptions that every change is
needed. Carry the complete evidence-backed release checklist forward.
