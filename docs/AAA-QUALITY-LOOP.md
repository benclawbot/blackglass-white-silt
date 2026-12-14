# White Silt: release prompt and quality loop

## Reusable prompt

> Work on the latest **published WHITE SILT** build, an original, single-player
> mobile-first browser FPS. Deliver a noticeably better game, not an assortment
> of shader effects. Start by playing a fixed slice on touch and desktop:
> title → loading → a sheltered interior → an open exterior → Focus and reload
> animation → an objective change → pause/resume → retry → exit. Include the
> original opener and representative later sectors. Capture comparable frames
> from the same viewpoints and measure stable frame time, draw calls, initial
> asset bytes and input regressions. Treat unsupported measurements as unknown.
>
> Audit the *whole* game: visual composition, materials and lighting;
> character and camera animation; clarity, variety and pacing of missions;
> touch, keyboard and accessibility; audio presence and continuity; startup,
> checkpoints, performance, and releases. For each evidence-backed gap, write
> what the player currently sees, the proposed change, and how to tell whether
> it is better. Implement all feasible fixes and visible improvements in the
> release, not just the easiest ticket. Carry genuinely blocked work forward
> with its reason. Do not count an internal refactor as a visible improvement.
>
> Preserve the cold industrial identity and clean FIELD CAM, and keep BODYCAM
> optional. Design original or properly licensed art and audio. Keep the
> project solo, playable without an account, accessible on touch, and free
> from networking features, real-world operating instructions and tactical
> simulation upgrades. No paid services or reference-game assets.
>
> Keep the live build stable. Run existing and new regression checks, render
> all changed shader variants, compare matching frames, check menus and
> progression with touch and keyboard, and exercise slow/failed startup.
> Don't trade mobile responsiveness for visual novelty. Compare median and tail frame times, and flag any repeatable regression of more than 5% at the same resolution and preset; measure again before publishing. In software tests,
> report the measured scenario and the limits; do not infer physical Android
> FPS. Publish only the verified bundle. Write the next version-specific
> prompt from the result, including the unresolved list and any player
> feedback, and repeat until the owner says stop. Never claim AAA parity on
> test counts alone.

## Pass 01: V25 to V26

V25 already has a reload performance, fitted Focus, optional mobile lens,
local room audio, and 11 playable chapters. Do not redo those by default.
Look for visibly stronger scene and character composition, clean touch input
and accessible settings, recovery and clarity around missions, more legible
audio contrast, and a more reliable first launch. Preserve all prior
checkpoints and skill curves. Treat lighting and character quality as separate
from cinematic lens settings. Compare current and new images at matching
orientation and quality, and use slow-loading, interrupted or quiet scenarios
as well as a successful run.

### What to compare, not just count

| Area | Player-facing question | Evidence to preserve |
| --- | --- | --- |
| Place | Can you tell at a glance which sector you're in? Does the nearest surface look as intentional as the skyline? | Same camera transform, exterior and interior frames; inspect edges and the scale of wear. |
| Motion | Can you read weight before, during and after a transition? Does a still frame still look grounded? | A short sequence through a stop, turn and recovery; check contacts and handheld clipping. |
| Mission | Do you know the next useful thing to do without stopping to read a wall of UI? | Full first run and retry, optional route, and progress state after returning from the pause menu. |
| Sound | Does an interior sound different from an exterior at the same volume? Does the mix recover when a phone interrupts it? | Matched short recordings or offline signal checks; interruption and mute scenarios. |
| Mobile | Can a thumb reach the controls without obscuring the action? Does the game stay responsive under load? | Small portrait and low-height landscape, a simultaneous touch gesture, and sustained frame-time samples. |
| Delivery | Is the audited build exactly the one served? | Regression results, source revision, successful deploy and matching live version. |

Use [MDN’s WebGL performance guide](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)
for renderer tradeoffs and [WCAG 2.2 target-size guidance](https://www.w3.org/TR/WCAG22/#target-size-minimum)
for accessible pointer targets. Keep the game's existing 48 CSS pixel target for
primary touch controls. These references inform the acceptance checks; they
do not certify conformance or hardware performance.

### Next audit brief: V26 baseline

Recheck the published V26 rather than applying the V25 defects again. Walk
the same Archive, Kilns and opening quarry views, then sample every remaining
sector in small portrait and short landscape. In addition to any new player
reports, investigate: whether each room tells a different story through
close-up prop silhouettes; whether key objects read without the HUD; where
ambient and interaction audio feel repetitive; whether HUD captions remain
legible while moving; and what work the largest visible draws actually do.
Build and ship the resulting verified improvements as one coherent pass.
Measure a sustained Android session if hardware becomes available; until
then, label synthetic results as software checks, never an on-device result.
