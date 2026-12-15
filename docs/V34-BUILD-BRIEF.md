# V34: A clear pump hall and dependable return

Baseline: public V33, 397 checks. Continue independently scoped original
visual, audio, UX and rendering work. Keep all game collision, walkable
routes, solo mission rules, timing, and checkpoint behavior.

- **Flood Mark clearance.** The paired cyan bypass pieces visibly cross
  the walkable corridor because the long dimension uses the wrong
  cylinder axis. Correct the render-only pipe placement and form: paired
  overhead lines, connected-looking joints, and clear side/return views.
  Test visual clearance against the unchanged map and keep geometry
  budgets defensible. Do not change the mission or its collision checks.
- **Return from graphics loss.** A WebView can deliver queued callbacks
  while hidden; V33 can rebuild graphics and render a recovery frame in
  the background. Keep the original run and menu snapshot, discard stale
  pending restorations on repeat loss, and rebuild the first frame only
  when visible. Do not advance time, duplicate records, or auto-resume.
  Keep cold boot recovery and Reload fallback intact.
- **Solo continuity.** Review access to real checkpoint retries when
  browsing the title. Improve the discoverability of local results and
  keyboard/touch focus, without changing what is saved or advancing a run
  merely by viewing a result.
- **Sight, sound, and cost.** Inspect Flood Mark’s room sound and repeated
  cues, everyday crew motion, and repeatable rendering costs. Preserve V33
  audio and motion fixes, use native software comparisons, and avoid
  speculative churn or device FPS claims.
- **Ship gate.** Full tests, all eleven software openings, paused/hidden
  graphics checks, touch and desktop presentation. Verify the existing
  public Site and GitHub only after a complete green build. Then continue
  the next pass from the newest evidence.
