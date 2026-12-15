# V33: Coherent machinery, dependable touch

Baseline: public V32 with 379 checks. Keep original art, solo play,
existing layout, mission timing, route states and camera/quality choices.

- **Cage Nine at walking distance.** The hanging mechanism reads as a flat
  plate and a cage made of rods. Improve its fictional hoist, paired visual
  lines and carriage with coherent surfaces in the current overhead space.
  Preserve all real game clearances and gate behavior. Compare the approach,
  opposite side, opening and turning through the same camera poses.
- **Touch transitions.** A revoked touch capture can still commit a pending
  short tap, and the next app view can retain browser capture after the game
  clears its own input. Cancel only an uncommitted contact on interruption,
  preserve real short taps, explicitly release captured controls when
  parking the run, and require a fresh touch after orientation changes.
  Retain keyboard input and unaffected multi-touch during ordinary resizes.
- **Clarity and accessible navigation.** Audit real repeated and timed
  objectives, Help and pause/debrief focus, keyboard and touch. Improve
  verified visibility and accessibility problems without changing the
  objective or checkpoint rules.
- **Motion and acoustics.** Inspect long pacing and repeated idle transitions
  for obvious foot discontinuities, and give the hoist and adjacent rooms
  convincing spatial audio without drowning out station timing cues.
- **Cost and long-session stability.** Remove demonstrated offscreen GPU
  work or long-lived resource problems without changing the intended image.
  Use matched fixed software sequences and explicit regression coverage;
  separate those conditions from actual Android performance.
- **Ship gate.** Preserve prior regression behavior, run the full suite,
  render all eleven openings and check desktop/touch/rotation transitions.
  Release to the existing public Site and GitHub only after verification,
  then begin the next pass from the new evidence.
